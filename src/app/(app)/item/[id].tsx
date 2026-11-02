import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Button } from '@/components/button';
import { PressableScale } from '@/components/pressable-scale';
import { Motion } from '@/constants/motion';
import { ItemIcon } from '@/components/item-icon';
import { MiniStepper } from '@/components/mini-stepper';
import { Screen } from '@/components/screen';
import { Radius } from '@/constants/theme';
import { useCatalog } from '@/lib/catalog';
import { confirmDialog } from '@/lib/confirm';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { removeItem, restoreItem, setLevel, updateUsage } from '@/lib/pantry-actions';
import { addToList, listEntryFor } from '@/lib/shopping';
import { LASTS_DAYS, lastsIndex, lastsLabel, stockOf, tones, type PantryItem } from '@/lib/stock';
import { friendlyError } from '@/lib/supabase';
import { formatAmount } from '@/lib/units';
import { usePantry } from '@/providers/pantry';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';
import { Mascot } from '@/components/mascot';
import { Toggle } from '@/components/toggle';

const RING = 2 * Math.PI * 52;
// The one answer to "how much is left?", from full to finished.
const LEVELS = [
  { label: 'Full', fraction: 1 },
  { label: 'About ¾', fraction: 0.75 },
  { label: 'Half', fraction: 0.5 },
  { label: 'About ¼', fraction: 0.25 },
  { label: 'Almost out', fraction: 0.1 },
  { label: 'Finished', fraction: 0 },
] as const;

export default function ItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, now } = usePantry();
  const item = items.find((i) => i.id === id);

  useEffect(() => {
    if (!item) router.back(); // Removed here or on another phone.
  }, [item]);

  return item ? <ItemDetail item={item} now={now} /> : null;
}

function ItemDetail({ item, now }: { item: PantryItem; now: number }) {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { household } = useSession();
  const { upsertLocal, removeLocal, list } = usePantry();
  const listed = list.rows.some((r) => r.pantry_item_id === item.id || (item.catalog_id && r.catalog_id === item.catalog_id));
  const catalog = useCatalog();
  const category = catalog.find((c) => c.id === item.catalog_id)?.category ?? null;
  const lowAlert = household?.low_alert_days ?? 2;
  const stock = stockOf(item, lowAlert, now);
  const tone = tones(Colors)[stock.tone];
  const full = item.capacity ?? item.quantity;
  const amount = (n: number) => formatAmount(n, item.unit, item.count_noun);

  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // The row as it was before the last level change, so a mis-tap can be undone.
  const [undo, setUndo] = useState<PantryItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Usage edits save shortly after the last tap, so a few taps make one write.
  const [daily, setDaily] = useState(item.daily_use);
  const [users, setUsers] = useState(item.users_count);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(saveTimer.current ?? undefined), []);

  const queueUsage = (patch: { daily_use?: number; users_count?: number }) => {
    clearTimeout(saveTimer.current ?? undefined);
    saveTimer.current = setTimeout(async () => {
      try {
        upsertLocal(await updateUsage(item, stockOf(item, lowAlert, now).remaining, patch));
      } catch (e) {
        setError(friendlyError(e));
      }
    }, 600);
  };

  const level = async (remaining: number, label: string) => {
    setBusy(true);
    setError(null);
    try {
      const { row, before, observed } = await setLevel(item, remaining, now);
      setUndo(item);
      upsertLocal(row);
      setDaily(row.daily_use);
      if (remaining <= 0) feedback.sad();
      else feedback.pop();
      setNote(
        observed === null
          ? `${label}. Thanks!`
          : `${label}. Stocky learned: about ${amount(row.daily_use)} per person a day (was ${amount(before)}).`,
      );
    } catch (e) {
      haptic.error();
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const undoLevel = async () => {
    if (!undo) return;
    setBusy(true);
    try {
      const row = await restoreItem(undo);
      upsertLocal(row);
      setDaily(row.daily_use);
      haptic.select();
      setNote('Undone. Back to how it was.');
      setUndo(null);
    } catch (e) {
      haptic.error();
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const addToShoppingList = async () => {
    try {
      list.upsertLocal(await addToList(item.household_id, listEntryFor(item, catalog.find((c) => c.id === item.catalog_id))));
      feedback.pop();
    } catch (e) {
      haptic.error();
      setError(friendlyError(e));
    }
  };

  const confirmRemove = async () => {
    const ok = await confirmDialog({ title: `Remove ${item.name}?`, message: 'It disappears from the pantry on every phone in your home.', confirm: 'Remove', destructive: true });
    if (!ok) return;
    try {
      await removeItem(item);
      haptic.success();
      removeLocal(item.id);
    } catch (e) {
      setError(friendlyError(e));
    }
  };

  const perDay = item.daily_use * item.users_count;
  const runsOut =
    stock.remaining <= 0
      ? 'Ran out. Time to restock.'
      : stock.daysLeft === 0
        ? 'Runs out today'
        : stock.daysLeft === 1
          ? 'Runs out tomorrow'
          : stock.daysLeft < 7
            ? `Runs out ${new Date(now + (stock.remaining / perDay) * 86_400_000).toLocaleDateString('en-IN', { weekday: 'long' })}`
            : `Runs out around ${new Date(now + (stock.remaining / perDay) * 86_400_000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;

  return (
    <Screen back="Pantry" footer={<Button title={`Restock ${item.name}`} onPress={() => router.push({ pathname: '/add', params: { id: item.id } })} />}>
      <View style={styles.hero}>
        <ItemIcon emoji={item.emoji} name={item.name} category={category} size={88} />
        <Text style={Type.largeTitle}>{item.name}</Text>
        <Text style={Type.callout}>
          {amount(full)} pack · updated {relativeDay(item.updated_at, now)}
        </Text>
      </View>

      <View style={styles.statusCard}>
        <View style={styles.ring}>
          <Svg width={104} height={104} viewBox="0 0 120 120">
            <Circle cx={60} cy={60} r={52} fill="none" stroke={Colors.track} strokeWidth={12} />
            <Circle
              cx={60}
              cy={60}
              r={52}
              fill="none"
              stroke={tone.bar}
              strokeWidth={12}
              strokeLinecap="round"
              strokeDasharray={RING}
              strokeDashoffset={RING * (1 - stock.fraction)}
              transform="rotate(-90 60 60)"
            />
          </Svg>
          <View style={styles.ringCenter}>
            {stock.remaining <= 0 ? (
              <Text style={[styles.ringWord, { color: tone.text }]}>Out</Text>
            ) : (
              <>
                <Text style={styles.ringNumber}>{stock.daysLeft}</Text>
                <Text style={Type.footnote}>{stock.daysLeft === 1 ? 'day left' : 'days left'}</Text>
              </>
            )}
          </View>
        </View>
        <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
          <Text style={[Type.headline, { color: tone.text }]}>{runsOut}</Text>
          <Text style={Type.footnote}>About {amount(stock.remaining)} left</Text>
          <PressableScale
            onPress={addToShoppingList}
            disabled={listed}
            pressedScale={0.92}
            accessibilityRole="button"
            accessibilityLabel={listed ? `${item.name} is on the shopping list` : `Add ${item.name} to the shopping list`}
            style={[styles.listPill, listed && { backgroundColor: Colors.plentyTint }]}>
            <Text style={[styles.listPillText, listed && { color: Colors.plenty }]}>{listed ? '✓ On the list' : '+ Shopping list'}</Text>
          </PressableScale>
        </View>
      </View>

      <View style={styles.card}>
        <View style={{ gap: 2 }}>
          <Text style={Type.headline}>How much is left?</Text>
          <Text style={Type.footnote}>Telling Stocky what's really left is how it learns your home.</Text>
        </View>
        <View style={styles.levels}>
          {LEVELS.map((l) => {
            const tint = l.fraction === 0 ? { bg: Colors.lowTint, fg: Colors.low } : l.fraction < 0.2 ? { bg: Colors.soonTint, fg: Colors.soon } : null;
            return (
              <PressableScale
                key={l.label}
                disabled={busy}
                pressedScale={0.94}
                onPress={() => level(full * l.fraction, l.fraction === 0 ? 'Marked finished' : `Set to ${l.label.toLowerCase()}`)}
                accessibilityRole="button"
                style={[styles.levelChip, tint && { backgroundColor: tint.bg }, busy && { opacity: 0.5 }]}>
                <Text style={[styles.levelText, tint && { color: tint.fg }]}>{l.label}</Text>
              </PressableScale>
            );
          })}
        </View>
        {note ? (
          <Animated.View key={note} entering={Motion.rise} exiting={Motion.exit} style={styles.note} accessibilityLiveRegion="polite">
            <Mascot size={34} mood={/finished/i.test(note) ? 'sad' : 'excited'} fill={stock.fraction} noShadow />
            <Text style={[styles.noteText, { flex: 1 }]}>{note}</Text>
            {undo ? (
              <Pressable onPress={undoLevel} disabled={busy} hitSlop={10} accessibilityRole="button" accessibilityLabel="Undo">
                <Text style={styles.undo}>Undo</Text>
              </Pressable>
            ) : null}
          </Animated.View>
        ) : null}
        {error ? <Text style={[Type.footnote, { color: Colors.low }]}>{error}</Text> : null}
      </View>

      <View style={styles.card}>
        {full > 0 ? (
          <View style={styles.inline}>
            <Text style={Type.body}>A full pack lasts</Text>
            <MiniStepper
              label="A full pack lasts"
              value={lastsIndex(full / (daily * users))}
              min={0}
              max={LASTS_DAYS.length - 1}
              onChange={(i) => {
                // Not every item is daily (a curry packet, ketchup): spread the pack over the chosen days.
                const next = full / (LASTS_DAYS[i] * users);
                setDaily(next);
                queueUsage({ daily_use: next });
              }}
              format={(i) => lastsLabel(LASTS_DAYS[i])}
            />
          </View>
        ) : null}
        <View style={styles.inline}>
          <Text style={Type.body}>Used by</Text>
          <MiniStepper
            label="People who use it"
            value={users}
            onChange={(n) => {
              setUsers(n);
              queueUsage({ users_count: n });
            }}
            format={(n) => `${n} ${n === 1 ? 'person' : 'people'}`}
          />
        </View>
        <View style={styles.inline}>
          <View style={{ flex: 1 }}>
            <Text style={Type.body}>Adjust to my home</Text>
            <Text style={Type.footnote}>
              {item.learned_count > 0
                ? `Learned from ${item.learned_count} of your ${item.learned_count === 1 ? 'answer' : 'answers'}`
                : "Using Stocky's starting guess for now"}
            </Text>
          </View>
          <Toggle
            value={item.auto_learn}
            onValueChange={async (v) => {
              haptic.select();
              try {
                upsertLocal(await updateUsage(item, stock.remaining, { auto_learn: v }));
              } catch (e) {
                setError(friendlyError(e));
              }
            }}
          />
        </View>
      </View>

      <Button title={`Remove ${item.name}`} variant="plain" onPress={confirmRemove} />
    </Screen>
  );
}


function relativeDay(iso: string, now: number) {
  const days = Math.floor((now - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return new Date(iso).toLocaleDateString('en-IN', { weekday: 'long' });
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const useStyles = makeStyles((Colors, Type) => ({
  hero: { alignItems: 'center', gap: 6 },
  statusCard: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: Colors.card, borderRadius: Radius.card, padding: 16 },
  ring: { width: 104, height: 104 },
  ringCenter: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
  ringNumber: { ...Type.largeTitle, fontSize: 34, lineHeight: 38 },
  ringWord: { ...Type.title, fontSize: 26, lineHeight: 30 },
  listPill: { marginTop: 6, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: Colors.brandTint, justifyContent: 'center' },
  listPillText: { fontSize: 14, fontWeight: '600', color: Colors.brandText },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.brandTint, borderRadius: 14, padding: 12 },
  undo: { fontSize: 15, fontWeight: '700', color: Colors.brandText },
  noteText: { fontSize: 14, fontWeight: '600', color: Colors.brandText, lineHeight: 20 },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, padding: 16, gap: 14 },
  levels: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  levelChip: { flexBasis: '30%', flexGrow: 1, height: 40, borderRadius: 12, backgroundColor: Colors.ground, alignItems: 'center', justifyContent: 'center' },
  levelText: { fontSize: 15, fontWeight: '600', color: Colors.ink },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
}));
