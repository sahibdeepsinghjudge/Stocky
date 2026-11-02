import { useState } from 'react';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { router } from 'expo-router';

import { Button } from '@/components/button';
import { PressableScale } from '@/components/pressable-scale';
import { asVariant, Mascot } from '@/components/mascot';
import { Screen } from '@/components/screen';
import { Toggle } from '@/components/toggle';
import { LINKS } from '@/constants/links';
import { Radius } from '@/constants/theme';
import { confirmDialog, notify } from '@/lib/confirm';
import { feedback, setSounds, useSoundsOn } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { formatInviteCode, inviteMessage } from '@/lib/invite';
import { useMembers } from '@/lib/members';
import { disableReminders, enableReminders, remindersSupported, useReminderPref } from '@/lib/notifications';
import { FREE_ITEM_LIMIT, planOf } from '@/lib/purchases';
import { usePantry } from '@/providers/pantry';
import { friendlyError, supabase } from '@/lib/supabase';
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
  const { items } = usePantry();
  const [blocked, setBlocked] = useState(false);
  if (!household) return null;

  return (
    <Screen>
      <Text style={Type.largeTitle}>Settings</Text>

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
        <Text style={[Type.callout, { color: '#E4E1FF' }]}>They'll see and update the same pantry and list.</Text>
        <View style={styles.codeRow}>
          <Text style={styles.code} selectable>
            {formatInviteCode(household.invite_code)}
          </Text>
          <Button
            title="Share"
            variant="secondary"
            style={{ height: 50, borderWidth: 0 }}
            onPress={() => Share.share({ message: inviteMessage(household.name, household.invite_code) })}
          />
        </View>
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
      <View style={[styles.card, styles.plan]}>
        <Mascot size={48} fill={plan.unlocked ? 0.95 : 0.4} tile />
        <View style={{ flex: 1 }}>
          <Text style={Type.headline}>{plan.lifetime ? 'Stocky Lifetime' : plan.unlocked ? 'Stocky Pro' : 'Free plan'}</Text>
          <Text style={Type.footnote}>
            {plan.lifetime
              ? 'Unlocked for everyone at home, for life.'
              : plan.until
                ? `For everyone at home · renews ${plan.until.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                : `${Math.min(items.length, FREE_ITEM_LIMIT)} of ${FREE_ITEM_LIMIT} free items used.`}
          </Text>
        </View>
        {plan.unlocked ? (
          <View style={styles.active}>
            <Text style={styles.activeText}>Active</Text>
          </View>
        ) : (
          <Button title="Upgrade" style={{ height: 40, paddingHorizontal: 16 }} onPress={() => router.push('/unlock')} />
        )}
      </View>

      <View style={[styles.card, styles.setting]}>
        {remindersSupported ? (
          <>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={Type.headline}>Running-low reminders</Text>
                <Text style={Type.footnote}>On this phone. At most one an evening.</Text>
              </View>
              <Toggle
                value={reminders === 'on'}
                accessibilityLabel="Running-low reminders"
                onValueChange={async (on) => {
                  haptic.select();
                  if (!on) return disableReminders();
                  setBlocked(!(await enableReminders()));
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
        <View style={styles.segment} accessibilityRole="radiogroup">
          {(['system', 'light', 'dark'] as const).map((mode) => {
            const on = appearance === mode;
            return (
              <Pressable
                key={mode}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic.select();
                  setAppearance(mode);
                }}
                style={[styles.segmentItem, on && styles.segmentOn]}>
                <Text style={[styles.segmentText, on && { fontWeight: '700' }]}>{mode === 'system' ? 'Automatic' : mode === 'light' ? 'Light' : 'Dark'}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.card, styles.setting]}>
        <Text style={Type.headline}>Mark as running low when</Text>
        <View style={styles.segment} accessibilityRole="radiogroup">
          {[1, 2, 3].map((n) => {
            const on = household.low_alert_days === n;
            return (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={async () => {
                  if (on) return;
                  haptic.select();
                  const { error } = await supabase.from('households').update({ low_alert_days: n }).eq('id', household.id);
                  if (error) haptic.error();
                  else await refresh();
                }}
                style={[styles.segmentItem, on && styles.segmentOn]}>
                <Text style={[styles.segmentText, on && { fontWeight: '700' }]}>{n === 1 ? '1 day left' : `${n} days left`}</Text>
              </Pressable>
            );
          })}
        </View>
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
  invite: { backgroundColor: Colors.brand, borderRadius: 24, padding: 18, gap: 8 },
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
  segment: { flexDirection: 'row', height: 38, borderRadius: 10, backgroundColor: Colors.field, padding: 2 },
  segmentItem: { flex: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: Colors.segmentOn },
  segmentText: { fontSize: 14, color: Colors.ink },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.hairline },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 },
  editPill: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: Colors.brandTint, justifyContent: 'center' },
  editText: { fontSize: 15, fontWeight: '600', color: Colors.brandText },
}));
