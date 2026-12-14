import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Wordmark } from '@/components/brand-bar';
import { Button } from '@/components/button';
import { Mascot } from '@/components/mascot';
import { Celebration } from '@/components/celebration';
import { celebrationCopy, OfferFeatures, PlanPicker, planTerms, usePlanOffer } from '@/components/plan-offer';
import { Screen } from '@/components/screen';
import { freeLimitOf, planOf, REFERRAL_BONUS_CAP } from '@/lib/purchases';
import { usePantry } from '@/providers/pantry';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

export default function UnlockSheet() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { household } = useSession();
  const { items } = usePantry();
  const offer = usePlanOffer(() => router.back());
  const plan = planOf(household);
  const header = <View style={{ height: 20 }} />;

  if (offer.celebrating) return <Celebration {...celebrationCopy(offer.celebrating, household?.name ?? 'your home')} onDone={offer.finish} />;

  if (plan.unlocked) {
    return (
      <Screen
        sheet
        header={header}
        footer={
          <>
            <Button title="Back to Stocky" onPress={() => router.back()} />
            <Button title="Manage subscription" variant="plain" onPress={() => router.replace('/subscription')} />
          </>
        }>
        <View style={styles.center}>
          <Mascot size={130} mood="excited" fill={0.95} tile />
          <Text style={[Type.largeTitle, { textAlign: 'center' }]}>{plan.lifetime ? 'Stocky is yours for life' : "You're on Stocky Pro"}</Text>
          <Text style={[Type.callout, { textAlign: 'center' }]}>
            Unlocked for everyone in {household?.name}
            {plan.until ? ` until ${plan.until.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} (renews automatically, cancel anytime)` : ''}. Thank you for supporting Stocky!
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      sheet
      header={header}
      footer={
        <>
          <Button title={offer.cta} onPress={offer.buy} loading={offer.busy === 'buy'} disabled={!offer.canBuy || !!offer.busy} />
          <Button title="Restore purchase" variant="plain" onPress={offer.restore} loading={offer.busy === 'restore'} disabled={!offer.available || !!offer.busy} />
        </>
      }>
      <View style={styles.center}>
        <Mascot size={96} mood="happy" fill={0.6} tile />
        <Wordmark size={28} />
        <Text style={[Type.largeTitle, { textAlign: 'center' }]}>Unlock Stocky</Text>
        <Text style={[Type.callout, { textAlign: 'center' }]}>
          You're using {Math.min(items.length, freeLimitOf(household))} of {freeLimitOf(household)} free items. One plan covers everyone at home.
        </Text>
      </View>

      <PlanPicker plans={offer.plans} selected={offer.selected} onSelect={offer.select} />
      <OfferFeatures />

      <Text style={[Type.footnote, { textAlign: 'center' }]}>{planTerms(offer.selected, household?.name ?? 'your home')}</Text>
      {household?.referral_code && household.bonus_items < REFERRAL_BONUS_CAP ? (
        <Pressable onPress={() => router.replace('/refer')} accessibilityRole="button" style={styles.earn}>
          <Text style={{ fontSize: 22 }}>🎁</Text>
          <View style={{ flex: 1 }}>
            <Text style={Type.headline}>Not ready to pay?</Text>
            <Text style={Type.footnote}>Invite a friend to Stocky. When they start their home, you both get 5 more free items.</Text>
          </View>
          <Text style={styles.earnLink}>Invite ›</Text>
        </Pressable>
      ) : null}
      {!offer.available && __DEV__ ? (
        <Text style={[Type.footnote, { textAlign: 'center' }]}>Dev: add RevenueCat keys to .env.local, or unlock locally with scripts/unlock-home.mjs.</Text>
      ) : null}
      {offer.error ? <Text style={[Type.footnote, { color: Colors.low, textAlign: 'center' }]}>{offer.error}</Text> : null}
    </Screen>
  );
}

const useStyles = makeStyles((Colors) => ({
  center: { alignItems: 'center', gap: 10, paddingTop: 8 },
  earn: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: 18, padding: 14 },
  earnLink: { fontSize: 15, fontWeight: '700', color: Colors.brandText },
}));
