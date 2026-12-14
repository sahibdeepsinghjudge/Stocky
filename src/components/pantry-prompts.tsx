import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/button';
import { Mascot } from '@/components/mascot';
import { Motion } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { useCatalog } from '@/lib/catalog';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { dismissReminderOffer, enableReminders, useReminderPref } from '@/lib/notifications';
import { snoozeNudge, useNudges } from '@/lib/nudge';
import { setLevel } from '@/lib/pantry-actions';
import { freeLimitOf, planOf, REFERRAL_BONUS_CAP } from '@/lib/purchases';
import { inviteMessage } from '@/lib/invite';
import { useInstallOffer } from '@/lib/install-app';
import { useMembers } from '@/lib/members';
import { shareOnWhatsApp } from '@/lib/share';
import { addToList, listEntryFor } from '@/lib/shopping';
import { friendlyError } from '@/lib/supabase';
import { usePantry } from '@/providers/pantry';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

// "Bring your family in" comes back at most every 5 days after "Not now".
const FAMILY_NUDGE_KEY = 'stocky.familyNudgeSnoozedAt';
const FAMILY_NUDGE_SNOOZE = 5 * 86_400_000;
const familyNudgeSnoozed = () => {
  try {
    return Date.now() - Number(globalThis.localStorage?.getItem(FAMILY_NUDGE_KEY) ?? 0) < FAMILY_NUDGE_SNOOZE;
  } catch {
    return false;
  }
};

function when(t: number, now: number) {
  const days = Math.floor((now - t) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `on ${new Date(t).toLocaleDateString('en-IN', { weekday: 'long' })}`;
}

/**
 * Top-of-Pantry prompts, at most one at a time:
 * "Is the milk finished?" first (it feeds learning), otherwise the one-time reminders offer.
 */
export function PantryPrompts() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { household } = useSession();
  const { items, now, pausedSince, upsertLocal, list } = usePantry();
  const catalog = useCatalog();
  const pref = useReminderPref();
  const isListed = (item: (typeof items)[number]) =>
    list.rows.some((r) => r.pantry_item_id === item.id || (item.catalog_id && r.catalog_id === item.catalog_id));
  // Already on the shopping list means someone knows it's finished: don't ask. Nor while paused.
  const nudges = useNudges(items, household?.low_alert_days ?? 2, now).filter(({ item }) => pausedSince === null && !isListed(item));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const members = useMembers(household?.id);
  const installOffer = useInstallOffer();
  const [familySnoozed, setFamilySnoozed] = useState(familyNudgeSnoozed);

  const answer = async (finished: boolean) => {
    const { item } = nudges[0];
    setBusy(true);
    try {
      // "Still some left": assume a little (15% of a pack) — that alone tells the learning we use it slower.
      const { row } = await setLevel(item, finished ? 0 : (item.capacity ?? item.quantity) * 0.15, now);
      upsertLocal(row);
      if (finished && !isListed(item)) {
        list.upsertLocal(await addToList(item.household_id, listEntryFor(item, catalog.find((c) => c.id === item.catalog_id))));
      }
      if (finished) feedback.sad();
      else feedback.pop();
      setNote(finished ? `Got it. ${item.name} is on your shopping list.` : `Thanks! Stocky now expects ${item.name.toLowerCase()} to last a bit longer.`);
    } catch (e) {
      haptic.error();
      setNote(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  if (note) {
    return (
      <Animated.View key="note" entering={Motion.enter}>
        <Pressable onPress={() => setNote(null)} style={[styles.note, { flexDirection: 'row', alignItems: 'center', gap: 10 }]} accessibilityLiveRegion="polite" accessibilityHint="Tap to dismiss">
          <Mascot size={34} mood="excited" fill={0.8} noShadow />
          <Text style={[styles.noteText, { flex: 1 }]}>{note}</Text>
        </Pressable>
      </Animated.View>
    );
  }

  if (nudges.length) {
    const { item, expectedAt } = nudges[0];
    return (
      // Keyed by item so answering one fades the next in. Fade in only (see the paused banner on Pantry).
      <Animated.View key={item.id} entering={Motion.enter} style={styles.card}>
        <Pressable onPress={() => snoozeNudge(item.id)} hitSlop={10} style={styles.close} accessibilityRole="button" accessibilityLabel="Not now">
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={Colors.inkSecondary} strokeWidth={3} strokeLinecap="round">
            <Path d="M6 6l12 12M18 6L6 18" />
          </Svg>
        </Pressable>
        <View style={styles.head}>
          <Mascot size={52} mood="thinking" fill={0.08} />
          <View style={{ flex: 1, paddingRight: 20 }}>
            <Text style={Type.title}>Is the {item.name.toLowerCase()} finished?</Text>
            <Text style={Type.footnote}>
              Stocky expected it to run out {when(expectedAt, now)}.{nudges.length > 1 ? ` 1 of ${nudges.length}.` : ''}
            </Text>
          </View>
        </View>
        <View style={styles.buttons}>
          <Button title="Yes, finished" onPress={() => answer(true)} disabled={busy} style={styles.button} />
          <Button title="Still some left" variant="secondary" onPress={() => answer(false)} disabled={busy} style={styles.button} />
        </View>
      </Animated.View>
    );
  }

  if (pref === 'unset' && items.length > 0) {
    return (
      <View style={styles.card}>
        <View style={styles.head}>
          <View style={styles.bell}>
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={Colors.brandText} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" />
              <Path d="M10 20a2 2 0 0 0 4 0" />
            </Svg>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={Type.headline}>Get a heads-up before things run out</Text>
            <Text style={Type.footnote}>At most one reminder an evening, only when something is running low.</Text>
          </View>
        </View>
        <View style={styles.buttons}>
          <Button
            title="Turn on"
            style={styles.button}
            onPress={async () => {
              const ok = await enableReminders();
              if (ok) haptic.success();
              setNote(ok ? "Reminders are on. You'll hear from Stocky in the evening." : 'Notifications are off for Stocky. You can turn them on in Settings.');
            }}
          />
          <Button title="Not now" variant="secondary" style={styles.button} onPress={dismissReminderOffer} />
        </View>
      </View>
    );
  }

  const limit = freeLimitOf(household);
  const left = Math.max(0, limit - items.length);
  const showLimit = !planOf(household).unlocked && items.length >= limit - 5;
  const canEarn = !!household?.referral_code && household.bonus_items < REFERRAL_BONUS_CAP;
  const limitCard = (
    <View style={styles.limitCard}>
      <Pressable onPress={() => router.push('/unlock')} style={styles.limit} accessibilityRole="button">
        <Text style={styles.limitText}>{left ? `${left} free ${left === 1 ? 'item' : 'items'} left` : 'Free items used up'}</Text>
        <Text style={styles.limitLink}>See plans ›</Text>
      </Pressable>
      {canEarn ? (
        <Pressable onPress={() => router.push('/refer')} style={[styles.limit, styles.limitEarn]} accessibilityRole="button">
          <Text style={styles.limitText}>🎁 Invite a friend, you both get 5 more</Text>
          <Text style={styles.limitLink}>Invite ›</Text>
        </Pressable>
      ) : null}
    </View>
  );
  if (showLimit && left <= 2) return limitCard;

  // Alone in a home where more people eat: Stocky is at its best when everyone can say "milk's finished".
  if (household && members.length === 1 && household.people_count > 1 && items.length >= 3 && !familySnoozed) {
    const others = household.people_count - 1;
    return (
      <Animated.View key="family" entering={Motion.enter} style={styles.card}>
        <View style={styles.head}>
          <Mascot size={52} mood="excited" fill={0.7} />
          <View style={{ flex: 1 }}>
            <Text style={Type.headline}>Bring your family in</Text>
            <Text style={Type.footnote}>
              {others === 1 ? '1 more person eats' : `${others} more people eat`} at home. When they join, anyone can mark the milk finished and everyone sees the same list.
            </Text>
          </View>
        </View>
        <View style={styles.buttons}>
          <Button title="Send invite" variant="whatsapp" style={styles.button} onPress={() => shareOnWhatsApp(inviteMessage(household.name, household.invite_code))} />
          <Button
            title="Not now"
            variant="secondary"
            style={styles.button}
            onPress={() => {
              try {
                globalThis.localStorage?.setItem(FAMILY_NUDGE_KEY, String(Date.now()));
              } catch {}
              setFamilySnoozed(true);
            }}
          />
        </View>
      </Animated.View>
    );
  }

  if (showLimit) return limitCard;

  // Web app: put Stocky on the home screen so it's one tap away in the kitchen.
  if (installOffer.kind && items.length >= 3) {
    return (
      <Animated.View key="install" entering={Motion.enter} style={styles.card}>
        <View style={styles.head}>
          <Mascot size={52} mood="happy" fill={0.8} tile />
          <View style={{ flex: 1 }}>
            <Text style={Type.headline}>Put Stocky on your home screen</Text>
            <Text style={Type.footnote}>
              {installOffer.kind === 'ios'
                ? 'Tap the Share button in Safari, then "Add to Home Screen". Stocky opens like an app, one tap from the kitchen.'
                : 'It opens like an app, one tap from the kitchen. Free, and it takes no space.'}
            </Text>
          </View>
        </View>
        <View style={styles.buttons}>
          {installOffer.kind === 'prompt' ? <Button title="Add Stocky" style={styles.button} onPress={installOffer.install} /> : null}
          <Button title={installOffer.kind === 'ios' ? 'Got it' : 'Not now'} variant="secondary" style={styles.button} onPress={installOffer.dismiss} />
        </View>
      </Animated.View>
    );
  }

  return null;
}

const useStyles = makeStyles((Colors, Type) => ({
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, padding: 16, gap: 14 },
  close: { position: 'absolute', top: 14, right: 14, zIndex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bell: { width: 48, height: 48, borderRadius: 14, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { flex: 1, height: 46, paddingHorizontal: 10 },
  limitCard: { backgroundColor: Colors.card, borderRadius: 14, overflow: 'hidden' },
  limitEarn: { borderTopWidth: 1, borderTopColor: Colors.hairline },
  limit: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  limitText: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: Colors.inkSecondary },
  limitLink: { fontSize: 14, fontWeight: '700', color: Colors.brandText },
  note: { backgroundColor: Colors.brandTint, borderRadius: 14, padding: 12 },
  noteText: { fontSize: 14, fontWeight: '600', color: Colors.brandText, lineHeight: 20 },
}));
