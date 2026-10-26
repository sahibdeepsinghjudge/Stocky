// How Stocky learns a home's usage. Pure functions so they're easy to test and explain.
//
// Model: each item burns down at  daily_use × users_count  per day (see stock.ts).
// Learning only needs one number per item: daily_use (one person's use per day).
//
// We learn when someone tells us the TRUE amount left ("Finished", "Almost out",
// "About half left"). Comparing that with what was bought, over the days since,
// gives an observed rate. We then move daily_use part of the way toward it.

export const LEARNING = {
  /** Ignore readings taken too soon after stocking; one day of noise dominates. */
  minDays: 0.5,
  /** First real reading replaces half of the catalog's generic guess... */
  firstWeight: 0.5,
  /** ...later readings move it 30%, so one odd week can't swing the estimate. */
  weight: 0.3,
  /** Readings wildly off (guests visited, a party) are capped. */
  maxFactor: 4,
  /**
   * "Finished" tapped this long after we predicted it ran out says nothing new:
   * it may have run out right on time and nobody tapped. Skip those.
   */
  lateFinishGraceDays: 1,
} as const;

const DAY_MS = 86_400_000;

type Stocked = { quantity: number; stocked_at: string; users_count: number; daily_use: number };

/** One person's actual use per day since the last stock-up, or null if we can't tell. */
export function observedDailyUse(item: Stocked, actualRemaining: number, now = Date.now()): number | null {
  const days = (now - new Date(item.stocked_at).getTime()) / DAY_MS;
  if (days < LEARNING.minDays) return null;
  const used = item.quantity - actualRemaining;
  if (used <= 0) return null; // Nothing used (or more than bought): no signal.

  const users = Math.max(1, item.users_count);
  const predictedDays = item.quantity / (item.daily_use * users);
  if (actualRemaining <= 0 && days - predictedDays > LEARNING.lateFinishGraceDays) return null;

  return used / days / users;
}

/** Moving average toward the observation, with outliers capped. */
export function learnDailyUse(current: number, observed: number, learnedCount: number): number {
  const capped = Math.min(current * LEARNING.maxFactor, Math.max(current / LEARNING.maxFactor, observed));
  const w = learnedCount === 0 ? LEARNING.firstWeight : LEARNING.weight;
  return current * (1 - w) + capped * w;
}
