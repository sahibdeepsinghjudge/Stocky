import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button } from '@/components/button';
import { Mascot } from '@/components/mascot';
import { Screen } from '@/components/screen';
import { Motion } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { notify } from '@/lib/confirm';
import { haptic } from '@/lib/haptics';
import { useMembers } from '@/lib/members';
import { freeLimitOf, getSubscriptionDetails, openManageSubscription, planOf, restorePurchase, type SubscriptionDetails } from '@/lib/purchases';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

const longDate = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const storeName = Platform.OS === 'ios' ? 'the App Store' : 'Google Play';

/**
 * Manage subscription: what plan the home is on, who pays, when it renews, and a clear way to
 * change or cancel it in the store. Shows what Stocky already knows straight away; the store's
 * details (cancelled? billing problem?) fill in a moment later.
 */
export default function SubscriptionSheet() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { household, session, refresh } = useSession();
  const members = useMembers(household?.id);
  const plan = planOf(household);
  const [details, setDetails] = useState<SubscriptionDetails | null>(null);
  const [restoring, setRestoring] = useState(false);

  const isBuyer = !!household?.unlocked_by && household.unlocked_by === session?.user.id;
  const payer = members.find((m) => m.user_id === household?.unlocked_by);

  useEffect(() => {
    if (!isBuyer) return;
    let live = true;
    getSubscriptionDetails()
      .then((d) => live && setDetails(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [isBuyer]);

  if (!household) return null;

  const cancelled = !!details && !details.willRenew && !plan.lifetime;
  const kind = plan.lifetime ? 'lifetime' : details?.kind;
  const title = plan.lifetime ? 'Stocky Lifetime' : plan.unlocked ? 'Stocky Pro' : 'Free plan';
  const status = !plan.unlocked ? 'Free' : plan.lifetime ? 'Lifetime' : cancelled ? 'Cancelled' : details?.billingIssue ? 'Payment issue' : 'Active';
  const statusTone = status === 'Active' || status === 'Lifetime' ? 'plenty' : status === 'Free' ? 'brand' : 'soon';

  const rows: { label: string; value: string }[] = [
    { label: 'Plan', value: kind === 'lifetime' ? 'Lifetime (one-time)' : kind === 'yearly' ? 'Yearly' : kind === 'monthly' ? 'Monthly' : plan.unlocked ? 'Subscription' : `Up to ${freeLimitOf(household)} items` },
    { label: 'Covers', value: `Everyone in ${household.name}` },
  ];
  if (plan.until) rows.push({ label: cancelled ? 'Unlocked until' : 'Renews on', value: longDate(plan.until) });
  if (plan.unlocked) rows.push({ label: 'Paid by', value: isBuyer ? 'You' : (payer?.name ?? 'A family member') });
  if (plan.unlocked) rows.push({ label: 'Billed through', value: plan.lifetime ? `${storeName} (paid once)` : storeName });

  const manage = async () => {
    haptic.tap();
    try {
      await openManageSubscription(details);
    } catch {
      notify(`Couldn't open ${storeName}`, `Open ${storeName} → Payments & subscriptions → Subscriptions → Stocky.`);
    }
  };

  const restore = async () => {
    setRestoring(true);
    try {
      await restorePurchase();
      await refresh();
      haptic.success();
      notify('Purchase restored', `${household.name} is unlocked again.`);
    } catch (e) {
      haptic.error();
      notify('Nothing to restore', e instanceof Error ? e.message : 'No Stocky purchase was found for this account.');
    } finally {
      setRestoring(false);
    }
  };

  const footer = !plan.unlocked ? (
    <Button title="See plans" onPress={() => router.replace('/unlock')} />
  ) : isBuyer && !plan.lifetime ? (
    <>
      <Button title={cancelled ? `Resubscribe in ${storeName}` : 'Change or cancel subscription'} onPress={manage} />
      <Button title="Restore purchase" variant="plain" onPress={restore} loading={restoring} />
    </>
  ) : (
    <Button title="Restore purchase" variant="secondary" onPress={restore} loading={restoring} />
  );

  return (
    <Screen sheet header={<View style={{ height: 20 }} />} footer={footer}>
      <View style={styles.hero}>
        <Mascot size={96} mood={plan.unlocked ? (cancelled ? 'thinking' : 'excited') : 'happy'} fill={plan.unlocked ? 0.95 : 0.4} tile />
        <Text style={[Type.largeTitle, { textAlign: 'center' }]}>{title}</Text>
        <View style={[styles.status, { backgroundColor: statusTone === 'plenty' ? Colors.plentyTint : statusTone === 'soon' ? Colors.soonTint : Colors.brandTint }]}>
          <Text style={[styles.statusText, { color: statusTone === 'plenty' ? Colors.plenty : statusTone === 'soon' ? Colors.soon : Colors.brandText }]}>{status}</Text>
        </View>
      </View>

      <View style={styles.card}>
        {rows.map((r, i) => (
          <View key={r.label} style={[styles.row, i < rows.length - 1 && styles.divider]}>
            <Text style={[Type.body, { color: Colors.inkSecondary }]}>{r.label}</Text>
            <Text style={[Type.body, styles.value]} numberOfLines={2}>
              {r.value}
            </Text>
          </View>
        ))}
      </View>

      <Animated.View entering={Motion.rise} style={styles.note}>
        <Text style={Type.headline}>{noteTitle()}</Text>
        <Text style={Type.footnote}>{noteBody()}</Text>
      </Animated.View>
    </Screen>
  );

  function noteTitle() {
    if (!plan.unlocked) return 'No subscription';
    if (plan.lifetime) return 'Nothing to cancel';
    if (!isBuyer) return `${payer?.name ?? 'The person who paid'} manages this plan`;
    if (cancelled) return 'Your subscription is cancelled';
    if (details?.billingIssue) return `${storeName} couldn't take the last payment`;
    return 'Cancel anytime';
  }

  function noteBody() {
    const until = plan.until ? longDate(plan.until) : 'the end of the period';
    if (!plan.unlocked) return `${household!.name} is on the free plan: up to ${freeLimitOf(household)} items, nothing to pay or cancel.`;
    if (plan.lifetime) return `This was a one-time purchase, so there's no subscription and nothing will be charged again.`;
    if (!isBuyer) return `The subscription is on their ${storeName} account, so only they can change or cancel it, from their own phone. You don't pay anything.`;
    if (cancelled) return `It won't renew. Everyone at home keeps Stocky Pro until ${until}, then it goes back to the free plan. Nothing in your pantry is deleted.`;
    if (details?.billingIssue) return `Update your payment method in ${storeName} to keep Stocky Pro for everyone at home.`;
    return `Cancelling happens in ${storeName}. Everyone at home keeps Stocky Pro until ${until}, then it goes back to the free plan (${freeLimitOf(household)} items). Nothing in your pantry is deleted.`;
  }
}

const useStyles = makeStyles((Colors) => ({
  hero: { alignItems: 'center', gap: 10, paddingTop: 4 },
  status: { height: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'center' },
  statusText: { fontSize: 13, fontWeight: '800' },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 50, paddingVertical: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.hairline },
  value: { flexShrink: 1, textAlign: 'right', fontWeight: '600' },
  note: { backgroundColor: Colors.card, borderRadius: Radius.card, padding: 16, gap: 4 },
}));
