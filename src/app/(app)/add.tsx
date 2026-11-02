import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/button';
import { PressableScale } from '@/components/pressable-scale';
import { ItemIcon } from '@/components/item-icon';
import { MiniStepper } from '@/components/mini-stepper';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { Motion } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { AISLE_ORDER } from '@/lib/categorize';
import { CATEGORY_LABELS, useCatalog, type CatalogItem } from '@/lib/catalog';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { addStock, estimateText, runsOutText } from '@/lib/pantry-actions';
import { parseList, type ParsedLine } from '@/lib/parse-list';
import { LASTS_DAYS, lastsIndex, lastsLabel, stockOf, type PantryItem } from '@/lib/stock';
import { isFreeLimitError } from '@/lib/purchases';
import { friendlyError } from '@/lib/supabase';
import { formatAmount, type Unit } from '@/lib/units';
import { useDebounced } from '@/lib/use-debounced';
import { usePantry } from '@/providers/pantry';
import { useSession, type Household } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';
import { MascotGuide } from '@/components/mascot-guide';
import { Mascot } from '@/components/mascot';

const POPULAR = ['milk', 'eggs', 'bread', 'atta', 'rice', 'onion', 'tomato', 'potato', 'toor-dal', 'curd', 'sugar', 'tea'];
const CUSTOM_DAYS_DEFAULT = 7;
// 4 equal columns: screen width minus the 20pt side padding and three 8pt gaps.
const GRID_COLUMNS = 4;
const GRID_GAP = 8;
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

type Mode = 'pick' | 'paste';
type Selection = { kind: 'catalog'; item: CatalogItem } | { kind: 'custom'; name: string } | null;

export default function AddGroceriesSheet() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { household } = useSession();
  // The empty pantry can open straight into "Paste a list".
  const { mode: startMode } = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>(startMode === 'paste' ? 'paste' : 'pick');
  const [added, setAdded] = useState<string | null>(null);
  if (!household) return null;

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <View style={{ width: 70 }} />
        <Text style={[Type.headline, { flex: 1, textAlign: 'center' }]}>Add groceries</Text>
        <Pressable onPress={() => router.back()} hitSlop={10} style={{ width: 70, alignItems: 'flex-end' }} accessibilityRole="button">
          <Text style={styles.done}>Done</Text>
        </Pressable>
      </View>
      <View style={styles.segment} accessibilityRole="tablist">
        {(['pick', 'paste'] as const).map((m) => (
          <Pressable
            key={m}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            onPress={() => {
              haptic.select();
              setMode(m);
            }}
            style={[styles.segmentItem, mode === m && styles.segmentOn]}>
            <Text style={[styles.segmentText, mode === m && { fontWeight: '600' }]}>{m === 'pick' ? 'Pick items' : 'Paste a list'}</Text>
          </Pressable>
        ))}
      </View>
      {added ? (
        <Animated.View key={added} entering={FadeIn.duration(200)} style={styles.added} accessibilityLiveRegion="polite">
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={Colors.plenty} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12.5l4.5 4.5L19 7.5" />
          </Svg>
          <Text style={styles.addedText} numberOfLines={1}>
            {added}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );

  return mode === 'pick' ? (
    <PickPane household={household} header={header} onAdded={setAdded} />
  ) : (
    <PastePane household={household} header={header} onAdded={setAdded} />
  );
}

type PaneProps = { household: Household; header: React.ReactNode; onAdded: (message: string) => void };

function PickPane({ household, header, onAdded }: PaneProps) {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { items, now, upsertLocal } = usePantry();
  const catalog = useCatalog();
  const { width } = useWindowDimensions();
  const tileWidth = Math.floor((width - 40 - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS);
  // Opened from an item's "Restock" button: start with that item picked.
  const { id: refillId } = useLocalSearchParams<{ id?: string }>();
  const [initial] = useState(() => {
    const item = refillId ? items.find((i) => i.id === refillId) : undefined;
    const c = item?.catalog_id ? catalog.find((x) => x.id === item.catalog_id) : undefined;
    const selection: Selection = c ? { kind: 'catalog', item: c } : item ? { kind: 'custom', name: item.name } : null;
    const lastPack = c ? c.sizes.indexOf(Number(item?.capacity)) : -1;
    return { selection, sizeIdx: lastPack >= 0 ? lastPack : c ? Math.min(1, c.sizes.length - 1) : 0, users: item?.users_count ?? household.people_count };
  });
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Selection>(initial.selection);
  const [sizeIdx, setSizeIdx] = useState(initial.sizeIdx);
  const [packs, setPacks] = useState(1);
  const [users, setUsers] = useState(initial.users);
  const [customUnit, setCustomUnit] = useState<Unit>('pcs');
  const [customAmount, setCustomAmount] = useState('');
  // Index into LASTS_DAYS once the user sets "Lasts about"; null = Stocky's guess.
  const [lastsPick, setLastsPick] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Tiles ticked for a quick batch add (usual pack, home's people count, Stocky's estimate).
  const [batch, setBatch] = useState<ReadonlySet<string>>(new Set());

  const inPantry = useMemo(() => new Map(items.filter((i) => i.catalog_id).map((i) => [i.catalog_id!, i])), [items]);

  const existing: PantryItem | undefined =
    selected?.kind === 'catalog'
      ? inPantry.get(selected.item.id)
      : selected?.kind === 'custom'
        ? items.find((i) => !i.catalog_id && i.name.toLowerCase() === selected.name.trim().toLowerCase())
        : undefined;
  const remaining = existing ? stockOf(existing, household.low_alert_days, now).remaining : 0;

  const unit: Unit = selected?.kind === 'catalog' ? selected.item.unit : (existing?.unit ?? customUnit);
  const noun = selected?.kind === 'catalog' ? selected.item.count_noun : null;
  const amount = selected?.kind === 'catalog' ? selected.item.sizes[sizeIdx] * packs : parseFloat(customAmount.replace(',', '.')) || 0;
  const total = remaining + amount;
  const guessedUse = existing?.daily_use ?? (selected?.kind === 'catalog' ? selected.item.daily_use : amount / (CUSTOM_DAYS_DEFAULT * Math.max(1, users)));
  const dailyUse = lastsPick !== null && total > 0 ? total / (LASTS_DAYS[lastsPick] * Math.max(1, users)) : guessedUse;
  const lastsShown = lastsPick ?? lastsIndex(total > 0 ? total / (guessedUse * Math.max(1, users)) : CUSTOM_DAYS_DEFAULT);
  const name = selected?.kind === 'catalog' ? selected.item.name : (selected?.name.trim() ?? '');

  const select = (next: Selection) => {
    haptic.select();
    Keyboard.dismiss();
    const prev = next?.kind === 'catalog' ? inPantry.get(next.item.id) : undefined;
    setSelected(next);
    setSizeIdx(next?.kind === 'catalog' ? Math.min(1, next.item.sizes.length - 1) : 0);
    setPacks(1);
    setUsers(prev?.users_count ?? household.people_count);
    setCustomAmount('');
    setLastsPick(null);
    setError(null);
  };

  const save = async () => {
    if (!selected || amount <= 0 || !name) return;
    setSaving(true);
    setError(null);
    try {
      const row = await addStock({
        householdId: household.id,
        existing,
        remaining,
        catalog: selected.kind === 'catalog' ? selected.item : undefined,
        custom: selected.kind === 'custom' ? { name, unit, dailyUse } : undefined,
        amount,
        users,
        dailyUse: lastsPick !== null ? dailyUse : undefined,
      });
      upsertLocal(row);
      // Refilling something you had → celebration; a brand-new item → a little pop.
      if (existing) feedback.yay();
      else feedback.pop();
      onAdded(`${name} added · ${estimateText(total, dailyUse, users).toLowerCase()}`);
      setSelected(null);
      setQuery('');
    } catch (e) {
      haptic.error();
      if (isFreeLimitError(e)) router.push('/unlock');
      else setError(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  const toggleBatch = (c: CatalogItem) => {
    haptic.select();
    setError(null);
    setBatch((prev) => {
      const next = new Set(prev);
      if (next.has(c.id)) next.delete(c.id);
      else next.add(c.id);
      return next;
    });
  };

  const saveBatch = async () => {
    setSaving(true);
    setError(null);
    let count = 0;
    try {
      for (const id of batch) {
        const c = catalog.find((x) => x.id === id);
        if (!c) continue;
        const prev = inPantry.get(id);
        const row = await addStock({
          householdId: household.id,
          existing: prev,
          remaining: prev ? stockOf(prev, household.low_alert_days, now).remaining : 0,
          catalog: c,
          amount: c.sizes[Math.min(1, c.sizes.length - 1)],
          users: prev?.users_count ?? household.people_count,
        });
        upsertLocal(row);
        count++;
        setBatch((b) => {
          const next = new Set(b);
          next.delete(id);
          return next;
        });
      }
      feedback.yay();
      onAdded(`${count} ${count === 1 ? 'item' : 'items'} added. Stocky will tell you before they run out.`);
    } catch (e) {
      haptic.error();
      if (isFreeLimitError(e)) {
        if (count) onAdded(`${count} added before the free limit`);
        router.push('/unlock');
      } else setError(`${count ? `Added ${count}, then stopped. ` : ''}${friendlyError(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const q = query.trim().toLowerCase();
  const results = q
    ? catalog.filter((c) => c.name.toLowerCase().includes(q) || c.aliases.some((a) => a.includes(q)) || c.id.includes(q)).slice(0, 20)
    : [];
  const popular = POPULAR.map((id) => catalog.find((c) => c.id === id)).filter((c): c is CatalogItem => !!c);
  // Everything else, by aisle, so a whole kitchen can be ticked off on one screen.
  const aisles = AISLE_ORDER.map((key) => ({ key, items: catalog.filter((c) => c.category === key && !POPULAR.includes(c.id)) })).filter((a) => a.items.length);

  const tile = (c: CatalogItem) => {
    const on = batch.has(c.id);
    return (
      <PressableScale
        key={c.id}
        onPress={() => toggleBatch(c)}
        onLongPress={() => select({ kind: 'catalog', item: c })}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={`${c.name}${inPantry.has(c.id) ? ', in your pantry' : ''}`}
        accessibilityHint="Press and hold to set the amount"
        style={[styles.tile, { width: tileWidth }, on && styles.tileOn]}>
        <ItemIcon emoji={c.emoji} name={c.name} category={c.category} size={46} />
        <Text style={[styles.tileText, on && { color: Colors.brandText }]} numberOfLines={1}>
          {c.name}
        </Text>
        {inPantry.has(c.id) ? <View style={styles.dot} /> : null}
        {on ? (
          <Animated.View entering={Motion.enter} exiting={Motion.exit} style={styles.tick}>
            <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M5 12.5l4.5 4.5L19 7.5" />
            </Svg>
          </Animated.View>
        ) : null}
      </PressableScale>
    );
  };

  return (
    <Screen
      sheet
      header={header}
      footer={
        selected ? (
          <Button title={existing ? `Restock ${name}` : `Add ${name || 'item'}`} onPress={save} loading={saving} disabled={amount <= 0 || !name} />
        ) : batch.size ? (
          <Button title={`Add ${batch.size} ${batch.size === 1 ? 'item' : 'items'}`} onPress={saveBatch} loading={saving} />
        ) : undefined
      }>
      {selected ? (
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <ItemIcon
              emoji={selected.kind === 'catalog' ? selected.item.emoji : null}
              name={name || '?'}
              category={selected.kind === 'catalog' ? selected.item.category : null}
              size={48}
            />
            <View style={{ flex: 1 }}>
              <Text style={Type.title}>{name || 'New item'}</Text>
              <Text style={Type.footnote}>
                {existing
                  ? `About ${formatAmount(remaining, unit, noun)} left`
                  : selected.kind === 'catalog'
                    ? CATEGORY_LABELS[selected.item.category]
                    : 'Not in our list. Added just for your home.'}
              </Text>
            </View>
            <Pressable onPress={() => select(null)} hitSlop={10} accessibilityRole="button">
              <Text style={styles.link}>Change</Text>
            </Pressable>
          </View>

          {selected.kind === 'catalog' ? (
            <View style={{ gap: 8 }}>
              <Text style={Type.label}>How much did you buy?</Text>
              <View style={styles.chips}>
                {selected.item.sizes.map((size, i) => (
                  <Pressable
                    key={size}
                    onPress={() => {
                      haptic.select();
                      setSizeIdx(i);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: i === sizeIdx }}
                    style={[styles.sizeChip, i === sizeIdx && styles.sizeChipOn]}>
                    <Text style={[styles.sizeText, i === sizeIdx && { color: '#FFFFFF' }]}>{formatAmount(size, unit, noun)}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.inline}>
                <Text style={Type.body}>Packs</Text>
                <MiniStepper label="Packs" value={packs} onChange={setPacks} max={20} format={(n) => `× ${n}`} />
              </View>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <TextField label="Name" value={selected.name} onChangeText={(t) => setSelected({ kind: 'custom', name: t })} autoCapitalize="words" maxLength={40} />
              {!existing ? (
                <View style={styles.chips}>
                  {(['pcs', 'g', 'ml'] as const).map((u) => (
                    <Pressable
                      key={u}
                      onPress={() => {
                        haptic.select();
                        setCustomUnit(u);
                      }}
                      style={[styles.sizeChip, customUnit === u && styles.sizeChipOn]}>
                      <Text style={[styles.sizeText, customUnit === u && { color: '#FFFFFF' }]}>{u === 'pcs' ? 'Pieces' : u === 'g' ? 'Grams' : 'Millilitres'}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              <TextField
                label={`How much did you buy? (${unit === 'pcs' ? 'pieces' : unit})`}
                value={customAmount}
                onChangeText={setCustomAmount}
                keyboardType="decimal-pad"
                placeholder={unit === 'pcs' ? 'e.g. 6' : 'e.g. 500'}
              />
            </View>
          )}

          <View style={styles.inline}>
            <Text style={Type.body}>Used by</Text>
            <MiniStepper label="People who use it" value={users} onChange={setUsers} format={people} />
          </View>

          <View style={styles.inline}>
            <Text style={Type.body}>Lasts about</Text>
            <MiniStepper label="Lasts about" value={lastsShown} onChange={setLastsPick} min={0} max={LASTS_DAYS.length - 1} format={(i) => lastsLabel(LASTS_DAYS[i])} />
          </View>

          {amount > 0 ? (
            <View style={styles.estimate}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={Colors.brandText} strokeWidth={2.2} strokeLinecap="round">
                <Circle cx={12} cy={12} r={9} />
                <Path d="M12 7v5l3 2" />
              </Svg>
              <View style={{ flex: 1 }}>
                <Text style={styles.estimateText}>{runsOutText(total, dailyUse, users)}</Text>
                {existing ? <Text style={[Type.footnote, { color: Colors.brandText }]}>Tops up to {formatAmount(total, unit, noun)}</Text> : null}
              </View>
            </View>
          ) : null}
          {error ? <Text style={[Type.footnote, { color: Colors.low }]}>{error}</Text> : null}
        </View>
      ) : (
        <>
          <View style={styles.search}>
            <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={Colors.inkSecondary} strokeWidth={2.4} strokeLinecap="round">
              <Circle cx={11} cy={11} r={7} />
              <Path d="M20 20l-3.5-3.5" />
            </Svg>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search milk, atta, dahi…"
              placeholderTextColor={Colors.inkSecondary}
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
              accessibilityLabel="Search groceries"
              selectionColor={Colors.brand}
              style={styles.searchInput}
            />
          </View>

          {q ? (
            <View style={styles.listCard}>
              {results.length === 0 ? (
                <View style={[styles.resultRow, { gap: 10 }]}>
                  <Mascot size={40} mood="thinking" fill={0.3} noShadow />
                  <Text style={[Type.callout, { flex: 1 }]}>Hmm, that's not in my list yet. Add it as your own item below.</Text>
                </View>
              ) : null}
              {results.map((c) => (
                <PressableScale key={c.id} pressedScale={0.98} onPress={() => select({ kind: 'catalog', item: c })} style={styles.resultRow} accessibilityRole="button">
                  <ItemIcon emoji={c.emoji} name={c.name} category={c.category} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={Type.headline}>{c.name}</Text>
                    <Text style={Type.footnote}>{CATEGORY_LABELS[c.category]}</Text>
                  </View>
                  {inPantry.has(c.id) ? <Text style={styles.tag}>In pantry</Text> : null}
                </PressableScale>
              ))}
              <PressableScale pressedScale={0.98} onPress={() => select({ kind: 'custom', name: query.trim().replace(/^\w/, (ch) => ch.toUpperCase()) })} style={styles.resultRow} accessibilityRole="button">
                <View style={styles.plusTile}>
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={Colors.brandText} strokeWidth={3} strokeLinecap="round">
                    <Path d="M12 5v14M5 12h14" />
                  </Svg>
                </View>
                <Text style={[Type.headline, { color: Colors.brandText, flex: 1 }]}>Add “{query.trim()}” as a new item</Text>
              </PressableScale>
            </View>
          ) : (
            <View style={{ gap: 16 }}>
              <View style={styles.hint}>
                <Text style={Type.headline}>Tap everything you have</Text>
                <Text style={Type.footnote}>
                  Stocky fills in the usual pack size. Press and hold an item to set the amount yourself. <Text style={{ color: Colors.brandText }}>●</Text> = already in your pantry.
                </Text>
              </View>
              <View style={{ gap: 8 }}>
                <Text style={styles.sectionLabel}>Popular</Text>
                <View style={styles.grid}>{popular.map(tile)}</View>
              </View>
              {aisles.map((a) => (
                <View key={a.key} style={{ gap: 8 }}>
                  <Text style={styles.sectionLabel}>{CATEGORY_LABELS[a.key] ?? a.key}</Text>
                  <View style={styles.grid}>{a.items.map(tile)}</View>
                </View>
              ))}
              {error ? <Text style={[Type.footnote, { color: Colors.low }]}>{error}</Text> : null}
              <Text style={[Type.footnote, { textAlign: 'center' }]}>Can't see it? Search above, or add anything as a new item.</Text>
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

function PastePane({ household, header, onAdded }: PaneProps) {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { items, now, upsertLocal } = usePantry();
  const catalog = useCatalog();
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Wait until they've finished typing or pasting, then read the whole list at once.
  const settled = useDebounced(text, 800);
  const reading = text.trim().length > 0 && text !== settled;
  const parsed = useMemo(() => parseList(settled, catalog), [settled, catalog]);

  const existingFor = (line: ParsedLine) =>
    line.item ? items.find((i) => i.catalog_id === line.item!.id) : items.find((i) => !i.catalog_id && i.name.toLowerCase() === line.name.toLowerCase());

  const addAll = async () => {
    setSaving(true);
    setError(null);
    let count = 0;
    try {
      for (const line of parsed) {
        const existing = existingFor(line);
        const users = existing?.users_count ?? household.people_count;
        const row = await addStock({
          householdId: household.id,
          existing,
          remaining: existing ? stockOf(existing, household.low_alert_days, now).remaining : 0,
          catalog: line.item ?? undefined,
          custom: line.item ? undefined : { name: line.name, unit: line.unit, dailyUse: line.amount / (CUSTOM_DAYS_DEFAULT * users) },
          amount: line.amount,
          users,
        });
        upsertLocal(row);
        count++;
      }
      feedback.yay();
      onAdded(`${count} ${count === 1 ? 'item' : 'items'} added to your pantry`);
      setText('');
    } catch (e) {
      haptic.error();
      if (isFreeLimitError(e)) {
        if (count) onAdded(`${count} added before the free limit`);
        router.push('/unlock');
      } else setError(`${count ? `Added ${count}, then stopped. ` : ''}${friendlyError(e)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      sheet
      header={header}
      footer={
        parsed.length && !reading ? <Button title={`Add ${parsed.length} ${parsed.length === 1 ? 'item' : 'items'}`} onPress={addAll} loading={saving} /> : undefined
      }>
      <MascotGuide mood="happy" fill={0.5} message="Paste a WhatsApp message or an order summary. I'll sort it out!" />
      <TextField
        label="Paste or type your list"
        hint="One item per line or comma-separated. Works with WhatsApp messages and order summaries."
        value={text}
        onChangeText={setText}
        multiline
        placeholder={'milk 2L\neggs 1 dozen\natta 5kg, onions 2kg'}
        autoCorrect={false}
        style={styles.pasteInput}
        textAlignVertical="top"
      />
      {reading ? (
        <View style={styles.reading} accessibilityLiveRegion="polite">
          <ActivityIndicator color={Colors.brand} />
          <Text style={Type.callout}>Reading your list…</Text>
        </View>
      ) : parsed.length ? (
        <Animated.View entering={FadeIn.duration(250)} style={styles.listCard}>
          {parsed.map((line, i) => {
            const existing = existingFor(line);
            return (
              <View key={`${line.raw}-${i}`} style={[styles.resultRow, i < parsed.length - 1 && styles.divider]}>
                <ItemIcon emoji={line.item?.emoji ?? null} name={line.name} category={line.item?.category} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={Type.headline}>{line.name}</Text>
                  <Text style={Type.footnote}>{formatAmount(line.amount, line.unit, line.item?.count_noun ?? null)}</Text>
                </View>
                <Text style={[styles.tag, !line.item && styles.tagNew]}>{existing ? 'Restock' : line.item ? 'New' : 'Custom'}</Text>
              </View>
            );
          })}
        </Animated.View>
      ) : null}
      {error ? <Text style={[Type.footnote, { color: Colors.low }]}>{error}</Text> : null}
    </Screen>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  header: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 4, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  done: { fontSize: 17, fontWeight: '600', color: Colors.brandText },
  segment: { flexDirection: 'row', height: 36, borderRadius: 10, backgroundColor: Colors.field, padding: 2 },
  segmentItem: { flex: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: Colors.segmentOn },
  segmentText: { fontSize: 14, color: Colors.ink },
  added: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.plentyTint, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  addedText: { flex: 1, fontSize: 14, fontWeight: '600', color: Colors.plenty },
  search: { height: 42, borderRadius: 12, backgroundColor: Colors.field, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontSize: 17, color: Colors.ink, height: 42 },
  sectionLabel: { ...Type.label, textTransform: 'uppercase', letterSpacing: 0.3, marginLeft: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  tile: { backgroundColor: Colors.card, borderRadius: 18, paddingVertical: 10, alignItems: 'center', gap: 5, borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: Colors.brand, backgroundColor: Colors.brandTint },
  tick: { position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center' },
  hint: { gap: 4, paddingHorizontal: 4 },
  tileText: { fontSize: 12, fontWeight: '600', color: Colors.ink, paddingHorizontal: 4 },
  dot: { position: 'absolute', top: 8, left: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.brand },
  listCard: { backgroundColor: Colors.card, borderRadius: Radius.card, paddingHorizontal: 14 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.hairline },
  plusTile: { width: 40, height: 40, borderRadius: 12, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  tag: { fontSize: 12, fontWeight: '700', color: Colors.plenty, backgroundColor: Colors.plentyTint, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  tagNew: { color: Colors.brandText, backgroundColor: Colors.brandTint },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, padding: 16, gap: 16 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  link: { fontSize: 15, fontWeight: '600', color: Colors.brandText },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sizeChip: { minWidth: 72, height: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: Colors.ground, alignItems: 'center', justifyContent: 'center' },
  sizeChipOn: { backgroundColor: Colors.brand },
  sizeText: { fontSize: 15, fontWeight: '600', color: Colors.ink },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  estimate: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.brandTint, borderRadius: 14, padding: 12 },
  estimateText: { fontSize: 15, fontWeight: '600', color: Colors.brandText },
  reading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 18 },
  pasteInput: { height: 150, paddingTop: 14, paddingBottom: 14 },
}));
