import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/button';
import { ItemIcon } from '@/components/item-icon';
import { MiniStepper } from '@/components/mini-stepper';
import { Screen } from '@/components/screen';
import { Radius } from '@/constants/theme';
import { useCatalog } from '@/lib/catalog';
import { confirmDialog } from '@/lib/confirm';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { removeItem, setLevel, updateUsage } from '@/lib/pantry-actions';
import { addToList, listEntryFor } from '@/lib/shopping';
import { LASTS_DAYS, lastsIndex, lastsLabel, stockLabel, stockOf, tones, type PantryItem } from '@/lib/stock';
import { friendlyError } from '@/lib/supabase';
import { formatAmount } from '@/lib/units';
import { usePantry } from '@/providers/pantry';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';
import { Mascot } from '@/components/mascot';
import { Toggle } from '@/components/toggle';

const RING = 2 * Math.PI * 52;
const LEVELS = [
  { label: 'About ¾', fraction: 0.75 },
  { label: 'Half', fraction: 0.5 },
  { label: 'About ¼', fraction: 0.25 },
];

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
    <Screen back="Pantry" footer={<Button title="Refilled" onPress={() => router.push({ pathname: '/add', params: { id: item.id } })} />}>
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
            <Text style={styles.ringNumber}>{stock.remaining <= 0 ? 0 : stock.daysLeft}</Text>
            <Text style={Type.footnote}>{stock.daysLeft === 1 ? 'day left' : 'days left'}</Text>
          </View>
        </View>
        <View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}>
          <View style={[styles.pill, { backgroundColor: tone.tint }]}>
            <Text style={[styles.pillText, { color: tone.text }]}>{stockLabel(stock)}</Text>
          </View>
          <Text style={Type.headline}>{runsOut}</Text>
          <Text style={Type.footnote}>About {amount(stock.remaining)} left</Text>
        </View>
      </View>

      {note ? (
        <Animated.View key={note} entering={FadeIn.duration(200)} style={[styles.note, { flexDirection: 'row', alignItems: 'center', gap: 10 }]} accessibilityLiveRegion="polite">
          <Mascot size={34} mood={/finished/i.test(note) ? 'sad' : 'excited'} fill={stock.fraction} noShadow />
          <Text style={[styles.noteText, { flex: 1 }]}>{note}</Text>
        </Animated.View>
      ) : null}

      <View style={styles.actions}>
        <ActionTile label="Almost out" tint={Colors.soonTint} color={Colors.soon} icon="M7 16h10" disabled={busy} onPress={() => level(full * 0.1, 'Marked almost out')} />
        <ActionTile label="Finished" tint={Colors.lowTint} color={Colors.low} icon="M9.5 10l5 5M14.5 10l-5 5" disabled={busy} onPress={() => level(0, 'Marked finished')} />
        <ActionTile
          label={listed ? 'On the list' : 'Add to list'}
          tint={listed ? Colors.plentyTint : Colors.brandTint}
          color={listed ? Colors.plenty : Colors.brandText}
          icon={listed ? 'M8 12.5l3 3 5-6' : 'M12 8v8M8 12h8'}
          disabled={busy || listed}
          onPress={async () => {
            try {
              list.upsertLocal(await addToList(item.household_id, listEntryFor(item, catalog.find((c) => c.id === item.catalog_id))));
              feedback.pop();
            } catch (e) {
              setError(friendlyError(e));
            }
          }}
        />
      </View>

      <View style={styles.card}>
        <Text style={Type.headline}>How much is left?</Text>
        <View style={styles.levels}>
          {LEVELS.map((l) => (
            <Pressable key={l.label} disabled={busy} onPress={() => level(full * l.fraction, `Set to ${l.label.toLowerCase()}`)} style={({ pressed }) => [styles.levelChip, pressed && { opacity: 0.6 }]} accessibilityRole="button">
              <Text style={styles.levelText}>{l.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={Type.footnote}>Telling Stocky what's really left is how it learns your home.</Text>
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
            <Text style={Type.body}>Learn from my updates</Text>
            <Text style={Type.footnote}>
              {item.learned_count > 0 ? `Tuned from ${item.learned_count} ${item.learned_count === 1 ? 'update' : 'updates'}` : "Using Stocky's starting guess"}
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

      {error ? <Text style={[Type.footnote, { color: Colors.low }]}>{error}</Text> : null}
      <Button title={`Remove ${item.name}`} variant="plain" onPress={confirmRemove} />
    </Screen>
  );
}

function ActionTile({ label, tint, color, icon, onPress, disabled }: { label: string; tint: string; color: string; icon: string; onPress: () => void; disabled: boolean }) {
  const { Type } = useTheme();
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [styles.tile, (pressed || disabled) && { opacity: 0.6 }]}>
      <View style={[styles.tileIcon, { backgroundColor: tint }]}>
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round">
          <Path d="M7 3h10a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z" />
          <Path d={icon} />
        </Svg>
      </View>
      <Text style={Type.headline}>{label}</Text>
    </Pressable>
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
  pill: { paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: 'center' },
  pillText: { fontSize: 13, fontWeight: '700' },
  note: { backgroundColor: Colors.brandTint, borderRadius: 14, padding: 12 },
  noteText: { fontSize: 14, fontWeight: '600', color: Colors.brandText, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, backgroundColor: Colors.card, borderRadius: 20, paddingVertical: 14, alignItems: 'center', gap: 8 },
  tileIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, padding: 16, gap: 14 },
  levels: { flexDirection: 'row', gap: 8 },
  levelChip: { flex: 1, height: 40, borderRadius: 12, backgroundColor: Colors.ground, alignItems: 'center', justifyContent: 'center' },
  levelText: { fontSize: 15, fontWeight: '600', color: Colors.ink },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
}));
