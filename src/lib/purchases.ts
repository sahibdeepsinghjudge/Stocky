import { Platform } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';

import { supabase } from '@/lib/supabase';

// RevenueCat handles the store; Supabase (verify-unlock) decides whether the home is unlocked.
// Products: monthly + yearly subscriptions and a one-time lifetime product, all attached to the
// "stocky_pro" entitlement and to the current offering's Monthly / Annual / Lifetime packages in RevenueCat.

export const FREE_ITEM_LIMIT = 15;

const apiKey = Platform.select({
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
});

let configuredFor: string | null = null;

export const purchasesAvailable = () => !!apiKey;

/** Call once we know who's signed in, so purchases belong to that Supabase user. */
export async function setupPurchases(userId: string) {
  if (!apiKey || configuredFor === userId) return;
  if (configuredFor === null) Purchases.configure({ apiKey, appUserID: userId });
  else await Purchases.logIn(userId);
  configuredFor = userId;
}

export type PlanPackages = { annual: PurchasesPackage | null; monthly: PurchasesPackage | null; lifetime: PurchasesPackage | null };

/** The current offering's Yearly, Monthly and Lifetime packages (any may be missing). */
export async function getPlanPackages(): Promise<PlanPackages> {
  if (!apiKey) return { annual: null, monthly: null, lifetime: null };
  const current = (await Purchases.getOfferings()).current;
  return { annual: current?.annual ?? null, monthly: current?.monthly ?? null, lifetime: current?.lifetime ?? null };
}

type HomePlan = { unlocked_at: string | null; unlocked_until: string | null };

/** Is this home unlocked right now, and how? */
export function planOf(home: HomePlan | null | undefined) {
  const until = home?.unlocked_until ? new Date(home.unlocked_until) : null;
  const unlocked = !!home?.unlocked_at && (!until || until.getTime() > Date.now());
  return { unlocked, lifetime: unlocked && !until, until: unlocked ? until : null };
}

type VerifyResult = { unlocked: boolean; paidByOther?: boolean; error?: string };

async function verifyOnce(): Promise<VerifyResult> {
  const { data, error } = await supabase.functions.invoke<VerifyResult>('verify-unlock', { method: 'POST' });
  if (error) {
    // Supabase wraps non-2xx replies; surface the function's own message.
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(body?.error ?? 'Could not reach Stocky to confirm the purchase.');
  }
  if (!data?.unlocked) throw new Error(data?.error ?? 'No purchase found');
  return data;
}

/** Ask the server to unlock the home, retrying briefly (the store can take a moment to confirm). */
async function verify(attempts = 3): Promise<VerifyResult> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await verifyOnce();
    } catch (e) {
      last = e;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  throw last;
}

export type BuyResult = 'cancelled' | 'unlocked' | 'pending';

/**
 * Buy a plan. 'unlocked' = the server confirmed and the home is unlocked; 'pending' = the store
 * took the payment but the server couldn't confirm yet (the webhook / Restore will finish it).
 */
export async function buyPlan(pkg: PurchasesPackage): Promise<BuyResult> {
  let paid = false;
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    paid = Object.keys(customerInfo.entitlements.active).length > 0;
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return 'cancelled';
    throw e;
  }
  try {
    await verify();
    return 'unlocked';
  } catch (e) {
    if (paid) return 'pending';
    throw e;
  }
}

export async function restorePurchase(): Promise<void> {
  await Purchases.restorePurchases();
  await verify();
}

/** The buyer's phone re-checks a subscription near its end (backup for the renewal webhook). */
const checkedUntil = new Set<string>();

export async function refreshSubscription(home: HomePlan & { unlocked_by: string | null }, userId: string) {
  if (!apiKey || !home.unlocked_until || home.unlocked_by !== userId) return false;
  if (new Date(home.unlocked_until).getTime() - Date.now() > 24 * 3_600_000) return false;
  // Once per end date per app run, so a cancelled plan can't trigger a refresh loop.
  if (checkedUntil.has(home.unlocked_until)) return false;
  checkedUntil.add(home.unlocked_until);
  try {
    await verify();
    return true;
  } catch {
    return false;
  }
}

/** True for the database's "15 items" refusal (see enforce_free_limit). */
export const isFreeLimitError = (e: unknown) => /FREE_LIMIT/.test(e instanceof Error ? e.message : String((e as { message?: string })?.message ?? ''));
