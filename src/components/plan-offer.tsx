import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Radius } from '@/constants/theme';
import { notify } from '@/lib/confirm';
import { haptic } from '@/lib/haptics';
import { buyPlan, getPlanPackages, planOf, purchasesAvailable, restorePurchase, type PlanPackages } from '@/lib/purchases';
import { friendlyError, supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

export type PlanId = 'annual' | 'monthly' | 'lifetime';

// Shown only in development while the store isn't set up: real prices always come from Play / App Store.
// In a release build with no store price (e.g. the web app) the price is simply left out.
const FALLBACK: Record<PlanId, string> = __DEV__ ? { annual: '₹[YEARLY]', monthly: '₹[MONTHLY]', lifetime: '₹249' } : { annual: '', monthly: '', lifetime: '' };
const FEATURES = ['Track as many items as you like', 'Everyone at home included, free', 'Reminders and estimates that learn', 'All future updates'];

export type Plan = { id: PlanId; title: string; price: string; period: string; detail: string; badge: string | null };

function buildPlans(pkgs: PlanPackages): Plan[] {
  const annual = pkgs.annual?.product;
  const monthly = pkgs.monthly?.product;
  const savings = annual && monthly && monthly.price > 0 ? Math.round((1 - annual.price / (monthly.price * 12)) * 100) : 0;
  return [
    {
      id: 'annual',
      title: 'Yearly',
      price: annual?.priceString ?? FALLBACK.annual,
      period: '/year',
      detail: annual?.pricePerMonthString ? `Just ${annual.pricePerMonthString}/month, billed yearly` : 'Billed once a year',
      badge: savings > 0 ? `Save ${savings}%` : 'Best value',
    },
    { id: 'monthly', title: 'Monthly', price: monthly?.priceString ?? FALLBACK.monthly, period: '/month', detail: 'Cancel anytime', badge: null },
    { id: 'lifetime', title: 'Lifetime', price: pkgs.lifetime?.product.priceString ?? FALLBACK.lifetime, period: ' once', detail: 'Pay once, yours forever', badge: 'No subscription' },
  ];
}

/** Plans + buy/restore, shared by onboarding and the unlock sheet. */
export function usePlanOffer(onUnlocked?: () => void) {
  const { refresh, household } = useSession();
  const [pkgs, setPkgs] = useState<PlanPackages>({ annual: null, monthly: null, lifetime: null });
  const [selected, setSelected] = useState<PlanId>('annual');
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Set after a successful purchase: the screen shows the dancing Stocky. */
  const [celebrating, setCelebrating] = useState<PlanId | null>(null);

  useEffect(() => {
    getPlanPackages()
      .then((p) => {
        setPkgs(p);
        // Default to yearly; if the store doesn't offer it, fall back to whatever exists.
        if (!p.annual && (p.lifetime || p.monthly)) setSelected(p.lifetime ? 'lifetime' : 'monthly');
      })
      .catch(() => setError('Could not load prices. Check your connection.'));
  }, []);

  const plans = buildPlans(pkgs);
  const plan = plans.find((p) => p.id === selected)!;

  const fail = (e: unknown) => {
    haptic.error();
    const message = friendlyError(e);
    setError(message);
    notify('Purchase problem', message);
  };

  const buy = async () => {
    const pkg = pkgs[selected];
    if (!pkg || !household) return;
    setBusy('buy');
    setError(null);
    try {
      // One plan per family: check right before charging, in case someone at home just paid.
      const { data: latest } = await supabase.from('households').select('unlocked_at, unlocked_until').eq('id', household.id).single();
      if (planOf(latest).unlocked) {
        await refresh();
        notify('Already unlocked', `${household.name} is already on a plan, so there's nothing to pay. Enjoy!`);
        onUnlocked?.();
        return;
      }
      const result = await buyPlan(pkg);
      if (result === 'cancelled') return;
      await refresh();
      setCelebrating(selected);
      if (result === 'pending') {
        notify('Payment received', "We're still confirming it with the store. Your home unlocks in a moment; if not, tap Restore purchase.");
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy('restore');
    setError(null);
    try {
      await restorePurchase();
      await refresh();
      setCelebrating(selected);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const cta = !purchasesAvailable()
    ? Platform.OS === 'web'
      ? 'Upgrade in the Android or iOS app'
      : 'Purchases coming soon'
    : selected === 'lifetime'
      ? `Unlock for ${plan.price}`
      : `Continue · ${plan.price}${plan.period}`;

  return {
    plans,
    plan,
    selected,
    select: (id: PlanId) => {
      haptic.select();
      setSelected(id);
    },
    cta,
    canBuy: !!pkgs[selected] && purchasesAvailable(),
    available: purchasesAvailable(),
    busy,
    error,
    buy,
    restore,
    celebrating,
    /** Close the celebration and carry on. */
    finish: () => {
      setCelebrating(null);
      onUnlocked?.();
    },
  };
}

/** Three plan cards with a radio; the selected one is outlined in brand colour. */
export function PlanPicker({ plans, selected, onSelect }: { plans: Plan[]; selected: PlanId; onSelect: (id: PlanId) => void }) {
  const { Type } = useTheme();
  const styles = useStyles();
  return (
    <View style={{ gap: 10 }} accessibilityRole="radiogroup">
      {plans.map((p) => {
        const on = p.id === selected;
        return (
          <Pressable
            key={p.id}
            onPress={() => onSelect(p.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${p.title}, ${p.price}${p.period}. ${p.detail}`}
            style={[styles.plan, on && styles.planOn]}>
            <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={Type.headline}>{p.title}</Text>
              <Text style={Type.footnote}>{p.detail}</Text>
            </View>
            {p.price ? (
              <Text style={styles.price}>
                {p.price}
                <Text style={styles.period}>{p.period}</Text>
              </Text>
            ) : null}
            {p.badge ? (
              <View style={[styles.badge, p.id === 'lifetime' && styles.badgeAlt]}>
                <Text style={[styles.badgeText, p.id === 'lifetime' && styles.badgeTextAlt]}>{p.badge}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The reasons to unlock, as a checklist card. */
export function OfferFeatures() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.card}>
      {FEATURES.map((f) => (
        <View key={f} style={styles.feature}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={Colors.plenty} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12.5l4.5 4.5L19 7.5" />
          </Svg>
          <Text style={Type.body}>{f}</Text>
        </View>
      ))}
    </View>
  );
}

/** Store-required wording under the buy button. */
export function planTerms(id: PlanId, homeName: string) {
  return id === 'lifetime'
    ? `One-time payment. Covers everyone in ${homeName}.`
    : `Renews automatically until cancelled. Cancel anytime in Google Play → Subscriptions. Covers everyone in ${homeName}.`;
}

const useStyles = makeStyles((Colors, Type) => ({
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, padding: 18, gap: 14 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.card, padding: 16, borderWidth: 2, borderColor: 'transparent' },
  planOn: { borderColor: Colors.brand, backgroundColor: Colors.brandTint },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.chevron, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: Colors.brand },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: Colors.brand },
  price: { ...Type.title, fontSize: 20, lineHeight: 26 },
  period: { fontSize: 13, fontWeight: '500', color: Colors.inkSecondary },
  badge: { position: 'absolute', top: -10, right: 14, backgroundColor: Colors.brand, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 },
  badgeAlt: { backgroundColor: Colors.soonTint },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  badgeTextAlt: { color: Colors.soon },
}));

/** Words for the dancing-Stocky screen after a purchase. */
export function celebrationCopy(id: PlanId, homeName: string) {
  return id === 'lifetime'
    ? { title: 'Stocky is yours for life!', message: `Everyone in ${homeName} is unlocked forever. Thank you for supporting Stocky!` }
    : { title: 'Welcome to Stocky Pro!', message: `Everyone in ${homeName} is unlocked. Track as much as you like.` };
}
