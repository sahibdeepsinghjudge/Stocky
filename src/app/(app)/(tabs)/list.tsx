import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { interpolateColor, LayoutAnimationConfig, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/button';
import { ItemIcon } from '@/components/item-icon';
import { Mascot } from '@/components/mascot';
import { PressableScale } from '@/components/pressable-scale';
import { Screen } from '@/components/screen';
import { Duration, Ease, Motion, rollIn, rollOut } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { AISLE_EMOJI, AISLE_ORDER, categoryOf, stepAmount, UNIT_DEFAULTS } from '@/lib/categorize';
import { CATEGORY_LABELS, useCatalog, type CatalogItem } from '@/lib/catalog';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { listFooter } from '@/lib/invite';
import { shareText } from '@/lib/share';
import { parseList, searchCatalog } from '@/lib/parse-list';
import { addToList, finishShopping, listEntryFor, listEntryForCatalog, removeFromList, setDone, updateEntry, type ShoppingItem } from '@/lib/shopping';
import { isRunningLow, stockLabel, stockOf } from '@/lib/stock';
import { isFreeLimitError } from '@/lib/purchases';
import { friendlyError } from '@/lib/supabase';
import { formatAmount, type Unit } from '@/lib/units';
import { usePantry } from '@/providers/pantry';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

const MOVE = Motion.layout;
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The quantity typed after the name in the last comma segment ("milk 2L" → "2L"). */
const trailingQty = (segment: string) => segment.match(/\d+(?:\.\d+)?\s*[a-z]*\s*$/i)?.[0].trim() ?? '';

export default function ShoppingListScreen() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { household } = useSession();
  const { items: pantry, now, list, upsertLocal } = usePantry();
  const catalog = useCatalog();
  const [draft, setDraft] = useState('');
  const [removed, setRemoved] = useState<ShoppingItem | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  // Rows just added get a brief highlight so the eye finds them in their aisle.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = saveTimers.current;
    return () => timers.forEach(clearTimeout);
  }, []);
  const markFresh = (ids: string[]) => {
    setFresh(new Set(ids));
    clearTimeout(saveTimers.current.get('fresh'));
    saveTimers.current.set('fresh', setTimeout(() => setFresh(new Set()), 1600));
  };
  if (!household) return null;
  const lowAlert = household.low_alert_days;

  const rows = [...list.rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const toBuy = rows.filter((r) => !r.done);
  const inCart = rows.filter((r) => r.done);
  const catalogCategory = (catalogId: string | null) => catalog.find((c) => c.id === catalogId)?.category ?? null;

  // Auto-sorted into aisles, in the order you walk a shop.
  const aisles = AISLE_ORDER.map((key) => ({ key, rows: toBuy.filter((r) => categoryOf(r, catalog) === key) })).filter((a) => a.rows.length);

  const onList = (pantryId: string, catalogId: string | null) =>
    list.rows.some((r) => r.pantry_item_id === pantryId || (catalogId && r.catalog_id === catalogId));

  const withStock = pantry.map((item) => ({ item, stock: stockOf(item, lowAlert, now) })).filter(({ item }) => !onList(item.id, item.catalog_id));
  const suggestions = withStock.filter(({ stock }) => isRunningLow(stock, lowAlert)).sort((a, b) => a.stock.remaining - b.stock.remaining);
  // One-tap re-adds: the rest of the pantry, soonest to run out first.
  const quickAdds = withStock
    .filter(({ stock }) => !isRunningLow(stock, lowAlert))
    .sort((a, b) => a.stock.daysLeft - b.stock.daysLeft)
    .slice(0, 8);

  const segments = draft.split(/[\n,;]/);
  const typing = segments[segments.length - 1];
  const matches = searchCatalog(typing, catalog).filter((c) => !list.rows.some((r) => r.catalog_id === c.id));

  const run = async (work: () => Promise<void>) => {
    setError(null);
    try {
      await work();
    } catch (e) {
      haptic.error();
      if (isFreeLimitError(e)) router.push('/unlock');
      else setError(friendlyError(e));
    }
  };

  const suggest = (ids: string[]) =>
    run(async () => {
      feedback.pop();
      const added: string[] = [];
      for (const id of ids) {
        const item = pantry.find((p) => p.id === id)!;
        const row = await addToList(household.id, listEntryFor(item, catalog.find((c) => c.id === item.catalog_id)));
        list.upsertLocal(row);
        added.push(row.id);
      }
      markFresh(added);
      setRemoved(null);
    });

  const addText = (text: string) =>
    run(async () => {
      const lines = parseList(text, catalog);
      if (!lines.length) return;
      let skipped = 0;
      const added: string[] = [];
      for (const line of lines) {
        const inPantry = line.item ? pantry.find((p) => p.catalog_id === line.item!.id) : undefined;
        const duplicate = list.rows.some((r) => (line.item ? r.catalog_id === line.item.id : r.name.toLowerCase() === line.name.toLowerCase()));
        if (duplicate) {
          skipped++;
          continue;
        }
        const entry = inPantry
          ? { ...listEntryFor(inPantry), amount: line.amount }
          : line.item
            ? listEntryForCatalog(line.item, line.amount)
            : { pantry_item_id: null, catalog_id: null, name: line.name, emoji: null, unit: line.unit, count_noun: null, amount: line.amount };
        const row = await addToList(household.id, entry);
        list.upsertLocal(row);
        added.push(row.id);
      }
      markFresh(added);
      setDraft('');
      setRemoved(null);
      if (skipped) {
        haptic.warning();
        setMessage(`${skipped === 1 ? 'That item is' : `${skipped} items are`} already on the list.`);
      } else {
        feedback.pop();
        setMessage(null);
      }
    });

  // Tapping a suggestion while typing "pan 500g" adds Paneer 500 g, keeping anything typed before it.
  const pickMatch = (c: CatalogItem) => addText([...segments.slice(0, -1), `${c.name} ${trailingQty(typing)}`].join(','));

  const toggle = (row: ShoppingItem) =>
    run(async () => {
      if (row.done) haptic.select();
      else feedback.tick();
      if (editing === row.id) setEditing(null);
      list.upsertLocal({ ...row, done: !row.done }); // Optimistic: the tick should feel instant.
      try {
        list.upsertLocal(await setDone(row, !row.done));
      } catch (e) {
        list.upsertLocal(row);
        throw e;
      }
    });

  // Shown at once; saved after taps settle so quick − − − doesn't race itself.
  const change = (row: ShoppingItem, patch: { amount: number; unit?: Unit }) => {
    const next = { ...row, ...patch };
    list.upsertLocal(next);
    const timers = saveTimers.current;
    clearTimeout(timers.get(row.id));
    timers.set(
      row.id,
      setTimeout(() => {
        timers.delete(row.id);
        updateEntry(row, { amount: next.amount, unit: next.unit }).catch((e) => {
          haptic.error();
          setError(friendlyError(e));
        });
      }, 500),
    );
  };

  // Delete straight away (it's only a list), with Undo in case of a slip.
  const remove = (row: ShoppingItem) =>
    run(async () => {
      haptic.tap();
      // Mark it first so the row leaves with a slide, then drop it on the next frame.
      setLeaving(row.id);
      await new Promise((r) => requestAnimationFrame(r));
      list.removeLocal(row.id);
      try {
        await removeFromList(row);
      } catch (e) {
        list.upsertLocal(row);
        throw e;
      } finally {
        setLeaving(null);
      }
      setRemoved(row);
      setMessage(null);
    });

  const undoRemove = () =>
    run(async () => {
      if (!removed) return;
      const { pantry_item_id, catalog_id, name, emoji, unit, count_noun, amount } = removed;
      setRemoved(null);
      feedback.pop();
      const row = await addToList(household.id, { pantry_item_id, catalog_id, name, emoji, unit, count_noun, amount } as Parameters<typeof addToList>[1]);
      list.upsertLocal(row);
      markFresh([row.id]);
    });

  const finish = () =>
    run(async () => {
      setFinishing(true);
      try {
        const count = await finishShopping({
          householdId: household.id,
          lowAlertDays: lowAlert,
          peopleCount: household.people_count,
          now,
          bought: inCart,
          pantry,
          catalog,
          onRestocked: (row, listId) => {
            upsertLocal(row);
            list.removeLocal(listId);
          },
        });
        feedback.yay();
        setMessage(`${count} ${count === 1 ? 'item' : 'items'} restocked in your pantry.`);
      } finally {
        setFinishing(false);
      }
    });

  const shareList = () => {
    // WhatsApp formatting (*bold*) reads well there and harmlessly elsewhere.
    const text = aisles
      .map((a) => `*${CATEGORY_LABELS[a.key] ?? 'Other'}*\n${a.rows.map((r) => `• ${r.name} — ${formatAmount(r.amount, r.unit, r.count_noun)}`).join('\n')}`)
      .join('\n\n');
    shareText(`🛒 *${household.name} shopping list*\n\n${text}${household.referral_code ? `\n\n${listFooter(household.referral_code)}` : ''}`, 'The list');
  };

  const renderRow = (row: ShoppingItem, first: boolean) => (
    <ListRow
      key={row.id}
      row={row}
      first={first}
      category={categoryOf(row, catalog)}
      exit={leaving === row.id ? 'discard' : finishing && row.done ? 'restock' : 'fade'}
      fresh={fresh.has(row.id)}
      editing={editing === row.id}
      onToggle={() => toggle(row)}
      onRemove={() => remove(row)}
      onEdit={() => {
        haptic.select();
        setEditing(editing === row.id ? null : row.id);
      }}
      onChange={(patch) => change(row, patch)}
    />
  );

  return (
    <Screen tabs footer={inCart.length ? <Button title={`Done shopping · restock ${inCart.length}`} onPress={finish} loading={finishing} /> : undefined}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>{rows.length ? `${toBuy.length} to buy · ${inCart.length} in cart` : household.name}</Text>
          <Text style={Type.largeTitle}>Shopping List</Text>
        </View>
        {toBuy.length ? (
          <PressableScale onPress={shareList} hitSlop={8} accessibilityRole="button" accessibilityLabel="Share list" style={styles.iconButton}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={Colors.brandText} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
            </Svg>
          </PressableScale>
        ) : null}
      </View>

      {removed ? (
        <Animated.View key={`undo-${removed.id}`} entering={Motion.rise} exiting={Motion.exit} style={[styles.message, styles.removed]} accessibilityLiveRegion="polite">
          <Text style={[styles.messageText, { color: Colors.ink, flex: 1 }]}>{removed.name} removed from the list.</Text>
          <Pressable onPress={undoRemove} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>Undo</Text>
          </Pressable>
        </Animated.View>
      ) : message ? (
        <Animated.View key={message} entering={Motion.rise} exiting={Motion.exit} style={styles.message} accessibilityLiveRegion="polite">
          <Text style={styles.messageText}>{message}</Text>
        </Animated.View>
      ) : null}

      <Animated.View layout={MOVE} style={styles.addCard}>
        <View style={styles.addRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Add an item… e.g. paneer 200g"
            placeholderTextColor={Colors.inkTertiary}
            returnKeyType="done"
            onSubmitEditing={() => addText(draft)}
            submitBehavior="submit"
            autoCorrect={false}
            selectionColor={Colors.brand}
            accessibilityLabel="Item to add"
            style={styles.addInput}
          />
          <Button title="Add" onPress={() => addText(draft)} disabled={!draft.trim()} style={styles.addSubmit} />
        </View>
        {matches.length ? (
          <View style={styles.chips}>
            {matches.map((c) => (
              <Animated.View key={c.id} entering={Motion.enter}>
                <PressableScale onPress={() => pickMatch(c)} style={styles.chip} accessibilityRole="button" accessibilityLabel={`Add ${c.name}`}>
                  <Text style={styles.chipEmoji}>{c.emoji}</Text>
                  <Text style={styles.chipText}>{c.name}</Text>
                  {trailingQty(typing) ? null : <Text style={styles.chipHint}>{formatAmount(c.sizes[Math.min(1, c.sizes.length - 1)], c.unit, c.count_noun)}</Text>}
                </PressableScale>
              </Animated.View>
            ))}
          </View>
        ) : !draft.trim() && quickAdds.length ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.chipsLabel}>Quick add from your pantry</Text>
            <View style={styles.chips}>
              {quickAdds.map(({ item }) => (
                <Animated.View key={item.id} entering={Motion.enter} exiting={Motion.exit} layout={MOVE}>
                  <PressableScale onPress={() => suggest([item.id])} style={styles.chip} accessibilityRole="button" accessibilityLabel={`Add ${item.name} to the list`}>
                    <Text style={styles.chipEmoji}>{item.emoji ?? '+'}</Text>
                    <Text style={styles.chipText}>{item.name}</Text>
                  </PressableScale>
                </Animated.View>
              ))}
            </View>
          </View>
        ) : (
          <Text style={Type.footnote}>Add several at once with commas. Items sort themselves into aisles.</Text>
        )}
      </Animated.View>

      {suggestions.length ? (
        <Animated.View entering={Motion.enter} exiting={Motion.exit} layout={MOVE} style={styles.suggest}>
          <View style={styles.suggestHead}>
            <Text style={styles.suggestTitle}>You might be short on</Text>
            {suggestions.length > 1 ? (
              <Pressable onPress={() => suggest(suggestions.map((s) => s.item.id))} hitSlop={8} accessibilityRole="button">
                <Text style={styles.link}>Add all</Text>
              </Pressable>
            ) : null}
          </View>
          {suggestions.map(({ item, stock }) => (
            <Animated.View key={item.id} exiting={Motion.exit} layout={MOVE} style={styles.suggestRow}>
              <ItemIcon emoji={item.emoji} name={item.name} category={catalogCategory(item.catalog_id)} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={Type.headline}>{item.name}</Text>
                <Text style={[Type.footnote, { color: Colors.soon }]}>{stockLabel(stock)}</Text>
              </View>
              <PressableScale onPress={() => suggest([item.id])} pressedScale={0.9} style={styles.addPill} accessibilityRole="button" accessibilityLabel={`Add ${item.name} to the list`}>
                <Text style={styles.addPillText}>+ Add</Text>
              </PressableScale>
            </Animated.View>
          ))}
        </Animated.View>
      ) : null}

      {/* Rows animate as they come and go, but the list doesn't perform an entrance on every visit. */}
      <LayoutAnimationConfig skipEntering>
        {aisles.map((aisle) => (
          <Animated.View key={aisle.key} entering={Motion.enter} exiting={Motion.exit} layout={MOVE} style={{ gap: 8 }}>
            <Text style={styles.aisle}>
              {AISLE_EMOJI[aisle.key]}  {CATEGORY_LABELS[aisle.key] ?? 'Other'} · {aisle.rows.length}
            </Text>
            <View style={styles.card}>{aisle.rows.map((row, i) => renderRow(row, i === 0))}</View>
          </Animated.View>
        ))}

        {inCart.length ? (
          <Animated.View entering={Motion.enter} exiting={Motion.exit} layout={MOVE} style={{ gap: 8 }}>
            <Text style={styles.aisle}>✓  In the cart · {inCart.length}</Text>
            <View style={styles.card}>{inCart.map((row, i) => renderRow(row, i === 0))}</View>
          </Animated.View>
        ) : null}
      </LayoutAnimationConfig>

      {!rows.length && !suggestions.length ? (
        <Animated.View entering={Motion.rise} style={styles.empty}>
          <Mascot size={96} mood="happy" fill={0.85} />
          <Text style={[Type.callout, { textAlign: 'center' }]}>Nothing to buy. Your pantry is happy.</Text>
        </Animated.View>
      ) : null}
      {error ? <Text style={[Type.footnote, { color: Colors.low }]}>{error}</Text> : null}
    </Screen>
  );
}

type RowProps = {
  row: ShoppingItem;
  first: boolean;
  category: string | null;
  /** How the row leaves: swept left when deleted, slid right (to the pantry) when restocked. */
  exit: 'discard' | 'restock' | 'fade';
  fresh: boolean;
  editing: boolean;
  onToggle: () => void;
  onRemove: () => void;
  onEdit: () => void;
  onChange: (patch: { amount: number; unit?: Unit }) => void;
};

function ListRow({ row, first, category, exit, fresh, editing, onToggle, onRemove, onEdit, onChange }: RowProps) {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const [direction, setDirection] = useState<1 | -1>(1);
  const glow = useSharedValue(fresh ? 1 : 0);
  useEffect(() => {
    if (fresh) glow.set(withSequence(withTiming(1, { duration: 120, easing: Ease.out }), withDelay(300, withTiming(0, { duration: 1000, easing: Ease.inOut }))));
  }, [fresh, glow]);
  const glowStyle = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(glow.value, [0, 1], [Colors.card, Colors.brandTint]) }));
  // Pantry and catalog items keep their unit (the pantry tracks it); hand-typed ones can switch.
  const unitEditable = !row.catalog_id && !row.pantry_item_id;
  const step = (direction: 1 | -1) => {
    const next = stepAmount(row.amount, row.unit, direction);
    if (next === row.amount) return haptic.warning();
    haptic.select();
    setDirection(direction);
    onChange({ amount: next });
  };

  return (
    // Tick and delete are sibling buttons (nested buttons are invalid in the web build).
    <Animated.View
      entering={Motion.enter}
      exiting={exit === 'discard' ? Motion.discard : exit === 'restock' ? Motion.restock : Motion.exit}
      layout={MOVE}
      style={[styles.rowWrap, glowStyle]}>
      <View style={[styles.row, !first && styles.rowDivider]}>
        <Pressable onPress={onToggle} style={styles.rowTap} accessibilityRole="checkbox" accessibilityState={{ checked: row.done }} accessibilityLabel={row.name}>
          <Check done={row.done} />
          <View style={{ opacity: row.done ? 0.45 : 1 }}>
            <ItemIcon emoji={row.emoji} name={row.name} category={category} size={36} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.nameBox}>
              <Text style={[styles.name, row.done && styles.nameDone]} numberOfLines={1}>
                {row.name}
              </Text>
              <Strike done={row.done} />
            </View>
          </View>
        </Pressable>
        {row.done ? (
          <Text style={[Type.callout, { color: Colors.inkTertiary }]}>{formatAmount(row.amount, row.unit, row.count_noun)}</Text>
        ) : (
          <PressableScale
            onPress={onEdit}
            pressedScale={0.92}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`${formatAmount(row.amount, row.unit, row.count_noun)}. Change amount`}
            style={[styles.amount, editing && styles.amountOn]}>
            <Rolling text={formatAmount(row.amount, row.unit, row.count_noun)} direction={direction} style={[styles.amountText, editing && { color: Colors.brandText }]} />
          </PressableScale>
        )}
        <PressableScale onPress={onRemove} pressedScale={0.85} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Delete ${row.name}`} style={styles.delete}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={Colors.inkTertiary} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
          </Svg>
        </PressableScale>
      </View>

      {editing && !row.done ? (
        <Animated.View entering={Motion.rise} exiting={Motion.exit} style={styles.editor}>
          <View style={styles.stepper}>
            <Round minus onPress={() => step(-1)} />
            <Rolling text={formatAmount(row.amount, row.unit, row.count_noun)} direction={direction} style={styles.stepValue} />
            <Round onPress={() => step(1)} />
          </View>
          {unitEditable ? (
            <View style={styles.units}>
              {(['pcs', 'g', 'ml'] as const).map((u) => (
                <PressableScale
                  key={u}
                  onPress={() => {
                    if (u === row.unit) return;
                    haptic.select();
                    onChange({ unit: u, amount: UNIT_DEFAULTS[u] });
                  }}
                  pressedScale={0.9}
                  accessibilityRole="button"
                  accessibilityState={{ selected: u === row.unit }}
                  accessibilityLabel={{ pcs: 'Pieces', g: 'Weight', ml: 'Volume' }[u]}
                  style={[styles.unit, u === row.unit && styles.unitOn]}>
                  <Text style={[styles.unitText, u === row.unit && styles.unitTextOn]}>{{ pcs: 'pcs', g: 'kg/g', ml: 'L/ml' }[u]}</Text>
                </PressableScale>
              ))}
            </View>
          ) : null}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/**
 * The tick: the circle fills from its centre, then the checkmark draws itself left to right.
 * Unticking runs it backwards, quicker. Eased, never sprung.
 */
function Check({ done }: { done: boolean }) {
  const { Colors } = useTheme();
  const styles = useStyles();
  const fill = useSharedValue(done ? 1 : 0);
  const draw = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    if (done) {
      fill.set(withTiming(1, { duration: 180, easing: Ease.out }));
      draw.set(withDelay(80, withTiming(1, { duration: 220, easing: Ease.out })));
    } else {
      draw.set(withTiming(0, { duration: 120, easing: Ease.in }));
      fill.set(withTiming(0, { duration: Duration.exit, easing: Ease.in }));
    }
  }, [done, fill, draw]);
  const ring = useAnimatedStyle(() => ({ borderColor: interpolateColor(fill.value, [0, 1], [Colors.chevron, Colors.brand]) }));
  const disc = useAnimatedStyle(() => ({ opacity: fill.value, transform: [{ scale: 0.4 + fill.value * 0.6 }] }));
  const tick = useAnimatedProps(() => ({ strokeDashoffset: TICK_LENGTH * (1 - draw.value) }));
  return (
    <Animated.View style={[styles.check, ring]}>
      <Animated.View style={[styles.checkDisc, disc]} />
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
        <AnimatedPath d="M5 12.5l4.5 4.5L19 7.5" stroke="#FFFFFF" strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={TICK_LENGTH} animatedProps={tick} />
      </Svg>
    </Animated.View>
  );
}

// Length of the checkmark path (two legs: ~6.4 + ~13.4 units).
const TICK_LENGTH = 20;

/** A line sweeps across the name when it's ticked, and draws back when unticked. */
function Strike({ done }: { done: boolean }) {
  const styles = useStyles();
  const sweep = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    sweep.set(withTiming(done ? 1 : 0, { duration: done ? 260 : Duration.exit, easing: done ? Ease.out : Ease.in }));
  }, [done, sweep]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: sweep.value }] }));
  return <Animated.View pointerEvents="none" style={[styles.strike, style]} />;
}

/** A value that rolls to its new text: up when it grew, down when it shrank. */
function Rolling({ text, direction, style }: { text: string; direction: 1 | -1; style: object | object[] }) {
  const styles = useStyles();
  return (
    // Only roll on change, not when the row first appears.
    <View style={styles.rolling}>
      <LayoutAnimationConfig skipEntering>
        <Animated.Text key={text} entering={rollIn(direction)} exiting={rollOut(direction)} style={style} numberOfLines={1}>
          {text}
        </Animated.Text>
      </LayoutAnimationConfig>
    </View>
  );
}

function Round({ minus, onPress }: { minus?: boolean; onPress: () => void }) {
  const { Colors } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale onPress={onPress} pressedScale={0.85} hitSlop={6} accessibilityRole="button" accessibilityLabel={minus ? 'Less' : 'More'} style={styles.round}>
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={Colors.brandText} strokeWidth={3} strokeLinecap="round">
        <Path d={minus ? 'M5 12h14' : 'M12 5v14M5 12h14'} />
      </Svg>
    </PressableScale>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  kicker: { ...Type.label, textTransform: 'uppercase', letterSpacing: 0.3 },
  addCard: { backgroundColor: Colors.card, borderRadius: 22, padding: 14, gap: 12 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addInput: { flex: 1, height: 46, borderRadius: 12, backgroundColor: Colors.field, paddingHorizontal: 14, fontSize: 17, color: Colors.ink },
  addSubmit: { height: 46, paddingHorizontal: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipsLabel: { ...Type.label, textTransform: 'uppercase', letterSpacing: 0.3 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: Colors.brandTint },
  chipEmoji: { fontSize: 15 },
  chipText: { fontSize: 15, fontWeight: '600', color: Colors.brandText },
  chipHint: { fontSize: 13, color: Colors.inkSecondary },
  removed: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.card },
  rowWrap: { overflow: 'hidden', marginHorizontal: -16, paddingHorizontal: 16 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.hairline },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58 },
  rowTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58 },
  amount: { height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: Colors.field, justifyContent: 'center' },
  amountOn: { backgroundColor: Colors.brandTint },
  amountText: { fontSize: 14, fontWeight: '600', color: Colors.ink },
  editor: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingBottom: 12, paddingLeft: 40 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepValue: { minWidth: 64, textAlign: 'center', fontSize: 16, fontWeight: '600', color: Colors.ink },
  round: { width: 34, height: 34, borderRadius: 17, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  units: { flexDirection: 'row', gap: 6 },
  unit: { height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: Colors.field, justifyContent: 'center' },
  unitOn: { backgroundColor: Colors.ink },
  unitText: { fontSize: 13, fontWeight: '600', color: Colors.inkSecondary },
  unitTextOn: { color: Colors.ground },
  delete: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  message: { backgroundColor: Colors.plentyTint, borderRadius: 14, padding: 12 },
  messageText: { fontSize: 14, fontWeight: '600', color: Colors.plenty },
  suggest: { backgroundColor: Colors.suggestBg, borderRadius: Radius.card, paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  suggestHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  suggestTitle: { fontSize: 15, fontWeight: '700', color: Colors.suggestText },
  suggestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  link: { fontSize: 15, fontWeight: '600', color: Colors.brandText },
  addPill: { height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: Colors.card, justifyContent: 'center' },
  addPillText: { fontSize: 15, fontWeight: '600', color: Colors.brandText },
  aisle: { ...Type.label, textTransform: 'uppercase', letterSpacing: 0.3, marginLeft: 4 },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, paddingHorizontal: 16, overflow: 'hidden' },
  check: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: Colors.chevron, alignItems: 'center', justifyContent: 'center' },
  checkDisc: { position: 'absolute', top: -2, left: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.brand },
  name: { fontSize: 17, fontWeight: '500', color: Colors.ink },
  nameDone: { color: Colors.inkTertiary },
  nameBox: { alignSelf: 'flex-start', maxWidth: '100%', justifyContent: 'center' },
  strike: { position: 'absolute', left: -2, right: -2, top: '50%', height: 2, marginTop: -1, borderRadius: 1, backgroundColor: Colors.inkTertiary, transformOrigin: 'left' },
  rolling: { overflow: 'hidden', alignItems: 'center' },
  empty: { alignItems: 'center', gap: 10, paddingTop: 12 },
}));
