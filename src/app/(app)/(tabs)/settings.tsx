import { useState } from 'react';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { router } from 'expo-router';

import { Button } from '@/components/button';
import { PressableScale } from '@/components/pressable-scale';
import { asVariant, Mascot } from '@/components/mascot';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Toggle } from '@/components/toggle';
import { LINKS } from '@/constants/links';
import { Motion } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { confirmDialog, notify } from '@/lib/confirm';
import { connectorSupported } from '@/lib/connector';
import { feedback, setSounds, useSoundsOn } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { formatInviteCode, inviteMessage } from '@/lib/invite';
import { shareOnWhatsApp, shareText } from '@/lib/share';
import { useMembers } from '@/lib/members';
import { disableReminders, enableReminders, remindersSupported, useReminderPref } from '@/lib/notifications';
import { freeLimitOf, planOf } from '@/lib/purchases';
import { usePantry } from '@/providers/pantry';
import { friendlyError, supabase } from '@/lib/supabase';
import { openStoreListing, useStoreUpdate } from '@/lib/store-update';
import { useSession } from '@/providers/session';
import { makeStyles, setAppearance, useAppearance, useTheme } from '@/providers/theme';

export default function SettingsScreen() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { household, profile, role, session, signOut, refresh } = useSession();
  const members = useMembers(household?.id, `${profile?.display_name}:${profile?.mascot}`);
  const reminders = useReminderPref();
  const appearance = useAppearance();
  const plan = planOf(household);
  const soundsOn = useSoundsOn();
  const storeUpdate = useStoreUpdate();
  const { items } = usePantry();
  const [blocked, setBlocked] = useState(false);
  // Optimistic values: the control shows your choice at once; these clear when the real state lands.
  const [remindersWanted, setRemindersWanted] = useState<boolean | null>(null);
  const [lowDays, setLowDays] = useState<number | null>(null);
  if (!household) return null;
  const lowAlertDays = lowDays ?? household.low_alert_days;

  const changeLowDays = async (n: number) => {
    setLowDays(n);
    const { error } = await supabase.from('households').update({ low_alert_days: n }).eq('id', household.id);
    if (error) {
      setLowDays(null); // Slides back to what everyone at home still has.
      haptic.error();
      notify("Couldn't save that", friendlyError(error));
      return;
    }
    await refresh();
    setLowDays(null);
  };

  return (
    <Screen tabs>
      <Text style={Type.largeTitle}>Settings</Text>

      {storeUpdate ? (
        <Animated.View entering={Motion.rise} style={styles.update}>
          <Mascot size={52} mood="excited" fill={0.95} tile />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[Type.headline, { color: '#FFFFFF' }]}>New update available</Text>
            <Text style={[Type.footnote, { color: '#E4E1FF' }]}>Stocky {storeUpdate.version} is on the Play Store. Kindly download it.</Text>
          </View>
          <Button
            title="Update"
            variant="secondary"
            style={{ height: 40, paddingHorizontal: 16, borderWidth: 0 }}
            onPress={openStoreListing}
          />
        </Animated.View>
      ) : null}

      <PressableScale
        pressedScale={0.98}
        onPress={() => {
          haptic.tap();
          router.push('/details');
        }}
        accessibilityRole="button"
        accessibilityLabel={`${profile?.display_name}, ${household.name}. Edit details`}
        style={[styles.card, styles.profile]}>
        <Mascot size={64} variant={asVariant(profile?.mascot)} mood="happy" fill={0.7} tile />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={Type.title} numberOfLines={1}>
            {profile?.display_name}
          </Text>
          <Text style={Type.callout} numberOfLines={1}>
            {household.name} · {household.people_count} {household.people_count === 1 ? 'person' : 'people'}
          </Text>
        </View>
        <View style={styles.editPill}>
          <Text style={styles.editText}>Edit</Text>
        </View>
      </PressableScale>

      <Text style={styles.section}>Family</Text>
      <View style={styles.invite}>
        <Text style={[Type.title, { color: '#FFFFFF' }]}>Invite family</Text>
        <Text style={[Type.callout, { color: '#E4E1FF' }]}>They tap the link and they're in: same pantry, same list. Free for them.</Text>
        <View style={styles.codeRow}>
          <Text style={styles.code} selectable>
            {formatInviteCode(household.invite_code)}
          </Text>
          <Button
            title="Share"
            variant="secondary"
            style={{ height: 50, borderWidth: 0 }}
            onPress={() => shareText(inviteMessage(household.name, household.invite_code))}
          />
        </View>
        <Button title="Send on WhatsApp" variant="whatsapp" style={{ height: 50 }} onPress={() => shareOnWhatsApp(inviteMessage(household.name, household.invite_code))} />
      </View>

      <View style={styles.card}>
        {members.map((m, i) => (
          <View key={m.user_id} style={[styles.member, i < members.length - 1 && styles.divider]}>
            <Mascot size={42} variant={asVariant(m.mascot)} mood={i % 2 ? 'excited' : 'happy'} fill={0.6} tile />
            <View>
              <Text style={Type.headline}>{m.name}</Text>
              <Text style={Type.footnote}>
                {m.user_id === session?.user.id ? 'You' : 'Member'}
                {m.role === 'owner' ? ' · Owner' : ''}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <Text style={styles.section}>Stocky</Text>
      <PressableScale
        pressedScale={0.98}
        onPress={() => {
          haptic.tap();
          router.push(plan.unlocked ? '/subscription' : '/unlock');
        }}
        accessibilityRole="button"
        accessibilityLabel={plan.unlocked ? 'Manage subscription' : 'See plans'}
        style={[styles.card, styles.plan]}>
        <Mascot size={48} fill={plan.unlocked ? 0.95 : 0.4} tile />
        <View style={{ flex: 1 }}>
          <Text style={Type.headline}>{plan.lifetime ? 'Stocky Lifetime' : plan.unlocked ? 'Stocky Pro' : 'Free plan'}</Text>
          <Text style={Type.footnote}>
            {plan.lifetime
              ? 'Unlocked for everyone at home, for life.'
              : plan.until
                ? `For everyone at home · renews ${plan.until.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                : `${Math.min(items.length, freeLimitOf(household))} of ${freeLimitOf(household)} free items used.`}
          </Text>
        </View>
        {/* A label, not a button: the whole card is the button (nested buttons break on web). */}
        {plan.unlocked ? (
          <View style={styles.active}>
            <Text style={styles.activeText}>Manage</Text>
          </View>
        ) : (
          <View style={styles.upgrade}>
            <Text style={styles.upgradeText}>Upgrade</Text>
          </View>
        )}
      </PressableScale>

      {household.referral_code ? (
      <PressableScale
        pressedScale={0.98}
        onPress={() => {
          haptic.tap();
          router.push('/refer');
        }}
        accessibilityRole="button"
        accessibilityLabel="Give 5, get 5. Invite friends to Stocky"
        style={[styles.card, styles.plan]}>
        <View style={styles.gift}>
          <Text style={{ fontSize: 26 }}>🎁</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={Type.headline}>Give 5, get 5</Text>
          <Text style={Type.footnote}>
            {household.bonus_items ? `+${household.bonus_items} free items earned so far. ` : ''}Friends who start with your link get 5 extra items, and so do you.
          </Text>
        </View>
        <View style={styles.upgrade}>
          <Text style={styles.upgradeText}>Invite</Text>
        </View>
      </PressableScale>
      ) : null}

      <View style={[styles.card, styles.setting]}>
        {remindersSupported ? (
          <>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={Type.headline}>Running-low reminders</Text>
                <Text style={Type.footnote}>On this phone. At most one an evening.</Text>
              </View>
              <Toggle
                value={remindersWanted ?? reminders === 'on'}
                accessibilityLabel="Running-low reminders"
                onValueChange={async (on) => {
                  haptic.select();
                  setRemindersWanted(on);
                  try {
                    if (!on) {
                      setBlocked(false);
                      await disableReminders();
                    } else {
                      // The system may ask for permission; the switch already shows "on" meanwhile.
                      setBlocked(!(await enableReminders()));
                    }
                  } finally {
                    setRemindersWanted(null);
                  }
                }}
              />
            </View>
            {blocked ? (
              <Pressable onPress={() => Linking.openSettings()} accessibilityRole="link">
                <Text style={[Type.footnote, { color: Colors.brandText, fontWeight: '600' }]}>Notifications are off for Stocky. Open Settings to allow them.</Text>
              </Pressable>
            ) : null}
          </>
        ) : null}
        <View style={[styles.switchRow, remindersSupported && styles.topDivider]}>
          <View style={{ flex: 1 }}>
            <Text style={Type.headline}>Sounds</Text>
            <Text style={Type.footnote}>Chirps, pops and a little cheer when you restock.</Text>
          </View>
          <Toggle
            value={soundsOn}
            accessibilityLabel="Sounds"
            onValueChange={(on) => {
              setSounds(on);
              if (on) feedback.chirp();
              else haptic.select();
            }}
          />
        </View>
      </View>

      <View style={[styles.card, styles.setting]}>
        <Text style={Type.headline}>Appearance</Text>
        <Segmented
          accessibilityLabel="Appearance"
          options={APPEARANCE_OPTIONS}
          value={appearance}
          // Switching light/dark redraws every screen, so let the thumb land first.
          settleFirst
          onChange={setAppearance}
        />
      </View>

      <View style={[styles.card, styles.setting]}>
        <Text style={Type.headline}>Mark as running low when</Text>
        <Segmented accessibilityLabel="Mark as running low when" options={LOW_DAY_OPTIONS} value={lowAlertDays} onChange={changeLowDays} />
        <Text style={Type.footnote}>Pick more days if you shop less often. Applies to everyone at home.</Text>
      </View>

      <Text style={styles.section}>Help</Text>
      <View style={styles.card}>
        <SettingsRow
          label="Help & feedback"
          detail="Email us"
          onPress={() =>
            Linking.openURL(
              `mailto:${LINKS.supportEmail}?subject=${encodeURIComponent('Stocky feedback')}&body=${encodeURIComponent(`\n\n—\nStocky ${Constants.expoConfig?.version ?? ''}`)}`,
            ).catch(() => notify('No email app', `Write to us at ${LINKS.supportEmail}`))
          }
        />
        <SettingsRow label="Manage subscription" detail={plan.unlocked ? (plan.lifetime ? 'Lifetime' : 'Pro') : 'Free'} onPress={() => router.push('/subscription')} />
        {connectorSupported ? <SettingsRow label="Connect Claude" detail="Ask about your pantry" onPress={() => router.push('/connect-claude')} /> : null}
        <SettingsRow label="Privacy policy" onPress={() => WebBrowser.openBrowserAsync(LINKS.privacyPolicy)} last />
      </View>

      <Text style={styles.section}>Account</Text>
      <View style={styles.card}>
        <SettingsRow
          label="Leave home"
          destructive
          onPress={() => {
            const others = members.filter((m) => m.user_id !== session?.user.id);
            const message = !others.length
              ? `You're the only one in ${household.name}, so the home and its pantry will be deleted.`
              : role === 'owner'
                ? `${others[0].name} will look after ${household.name}. You can start or join another home after.`
                : `You'll stop seeing ${household.name}'s pantry and list. You can start or join another home after.`;
            confirmDialog({ title: `Leave ${household.name}?`, message, confirm: 'Leave', destructive: true }).then(async (ok) => {
              if (!ok) return;
              const { error } = await supabase.rpc('leave_household');
              if (error) return notify("Couldn't leave", friendlyError(error));
              haptic.success();
              await refresh(); // The root guard sends you back to start or join a home.
            });
          }}
        />
        <SettingsRow
          label="Delete account"
          destructive
          last
          onPress={async () => {
            const first = await confirmDialog({
              title: 'Delete your account?',
              message: 'Your name and sign-in are erased. Things you added stay in the home for your family.',
              confirm: 'Continue',
              destructive: true,
            });
            if (!first) return;
            const sure = await confirmDialog({ title: 'This cannot be undone', message: 'Delete your Stocky account permanently?', confirm: 'Delete forever', cancel: 'Keep my account', destructive: true });
            if (!sure) return;
            const { error } = await supabase.rpc('delete_my_account');
            if (error) return notify("Couldn't delete", friendlyError(error));
            haptic.success();
            await supabase.auth.signOut({ scope: 'local' });
          }}
        />
      </View>

      <PressableScale
        pressedScale={0.98}
        onPress={async () => {
          const ok = await confirmDialog({ title: 'Sign out of Stocky?', message: 'Your home and pantry stay safe. Sign in again with the same email to get back.', confirm: 'Sign out', destructive: true });
          if (ok) signOut();
        }}
        accessibilityRole="button"
        style={[styles.card, styles.signOut]}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={Colors.low} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4" />
        </Svg>
        <Text style={styles.signOutText}>Sign out</Text>
      </PressableScale>

      <View style={styles.footer}>
        <Mascot size={36} fill={0.6} />
        <Text style={styles.footerText}>Made in Amritsar</Text>
        <Text style={Type.footnote}>Stocky {Constants.expoConfig?.version ?? ''}</Text>
      </View>
    </Screen>
  );
}

const APPEARANCE_OPTIONS = [
  { value: 'system', label: 'Automatic' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

const LOW_DAY_OPTIONS = [
  { value: 1, label: '1 day left' },
  { value: 2, label: '2 days left' },
  { value: 3, label: '3 days left' },
] as const;

/** A tappable settings row with an optional detail and a chevron. */
function SettingsRow({ label, detail, onPress, destructive, last }: { label: string; detail?: string; onPress: () => void; destructive?: boolean; last?: boolean }) {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, !last && styles.divider, pressed && { backgroundColor: Colors.field, marginHorizontal: -16, paddingHorizontal: 16 }]}>
      <Text style={[Type.body, { flex: 1 }, destructive && { color: Colors.low, fontWeight: '500' }]}>{label}</Text>
      {detail ? (
        <Text style={[Type.callout, styles.rowDetail]} numberOfLines={1}>
          {detail}
        </Text>
      ) : null}
      {!destructive ? (
        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={Colors.chevron} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M9 5l7 7-7 7" />
        </Svg>
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  gift: { width: 48, height: 48, borderRadius: 14, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  invite: { backgroundColor: Colors.brand, borderRadius: 24, padding: 18, gap: 8 },
  update: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.brand, borderRadius: Radius.card, padding: 14 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  code: {
    flex: 1,
    height: 50,
    lineHeight: 50,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.16)',
    color: '#FFFFFF',
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 4,
    fontFamily: 'Menlo',
  },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, paddingHorizontal: 16 },
  setting: { paddingVertical: 16, gap: 12 },
  topDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.hairline, paddingTop: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  section: { ...Type.label, textTransform: 'uppercase', letterSpacing: 0.3, marginLeft: 4, marginBottom: -8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingVertical: 12 },
  rowDetail: { maxWidth: '55%' },
  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15 },
  signOutText: { fontSize: 17, fontWeight: '600', color: Colors.low },
  footer: { alignItems: 'center', gap: 4, paddingTop: 8, paddingBottom: 12 },
  footerText: { ...Type.headline, color: Colors.inkSecondary },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  active: { backgroundColor: Colors.plentyTint, paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: 'center' },
  activeText: { fontSize: 13, fontWeight: '700', color: Colors.plenty },
  upgrade: { backgroundColor: Colors.brand, paddingHorizontal: 16, height: 36, borderRadius: 18, justifyContent: 'center' },
  upgradeText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.hairline },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 },
  editPill: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: Colors.brandTint, justifyContent: 'center' },
  editText: { fontSize: 15, fontWeight: '600', color: Colors.brandText },
}));
