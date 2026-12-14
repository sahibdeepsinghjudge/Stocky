import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { Button } from '@/components/button';
import { MascotGuide } from '@/components/mascot-guide';
import { Celebration } from '@/components/celebration';
import { celebrationCopy, OfferFeatures, PlanPicker, planTerms, usePlanOffer } from '@/components/plan-offer';
import { Screen } from '@/components/screen';
import { freeLimitOf } from '@/lib/purchases';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

/**
 * The paywall, shown once during onboarding right after the home exists: the moment people
 * are most invested. Never a wall: "Start free" is always one tap away.
 */
export default function PlanScreen() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { household, role } = useSession();
  const { referredBy } = useLocalSearchParams<{ referredBy?: string }>();
  const next = role === 'owner' ? '/invite' : '/ready';
  const offer = usePlanOffer(() => router.replace(next));
  if (!household) return null;
  if (offer.celebrating) return <Celebration {...celebrationCopy(offer.celebrating, household.name)} onDone={offer.finish} />;

  return (
    <Screen
      step={{ current: 3, total: 4 }}
      footer={
        <>
          <Button title={offer.cta} onPress={offer.buy} loading={offer.busy === 'buy'} disabled={!offer.canBuy || !!offer.busy} />
          <Button title={`Start free with ${freeLimitOf(household)} items`} variant="plain" onPress={() => router.replace(next)} disabled={!!offer.busy} />
        </>
      }>
      <MascotGuide
        mood="excited"
        fill={0.7}
        message={
          referredBy
            ? `${household.name} is ready! Thanks to ${referredBy}, you start with ${freeLimitOf(household)} free items, and they got 5 extra too.`
            : `${household.name} is ready! Pick a plan and I'll look after your whole kitchen.`
        }
      />

      <PlanPicker plans={offer.plans} selected={offer.selected} onSelect={offer.select} />

      <OfferFeatures />

      <Text style={[Type.footnote, { textAlign: 'center' }]}>{planTerms(offer.selected, household.name)}</Text>
      <Text style={[Type.footnote, { textAlign: 'center' }]}>Not sure yet? Track up to {freeLimitOf(household)} items free and upgrade any time from Settings.</Text>
      <Pressable onPress={offer.restore} disabled={!offer.available || !!offer.busy} hitSlop={8} style={{ alignSelf: 'center' }} accessibilityRole="button">
        <Text style={styles.restore}>{offer.busy === 'restore' ? 'Restoring…' : 'Already bought? Restore purchase'}</Text>
      </Pressable>
      {offer.error ? <Text style={[Type.footnote, { color: Colors.low, textAlign: 'center' }]}>{offer.error}</Text> : null}
    </Screen>
  );
}

const useStyles = makeStyles((Colors) => ({
  restore: { fontSize: 14, fontWeight: '600', color: Colors.brandText },
}));
