import type { Palette } from '@/constants/theme';
import type { Unit } from '@/lib/units';

export type PantryItem = {
  id: string;
  household_id: string;
  catalog_id: string | null;
  name: string;
  emoji: string | null;
  unit: Unit;
  count_noun: string | null;
  quantity: number;
  stocked_at: string;
  daily_use: number;
  users_count: number;
  auto_learn: boolean;
  learned_count: number;
  /** Total right after the last stock-up; the meter's "full". */
  capacity: number | null;
  updated_at: string;
};

const DAY_MS = 86_400_000;

export type Stock = {
  /** Estimated amount left now, in the item's unit. */
  remaining: number;
  /** Whole days until it runs out (0 = today / already out). */
  daysLeft: number;
  /** remaining / capacity, 0–1, for the meter. */
  fraction: number;
  tone: 'out' | 'low' | 'soon' | 'plenty';
};

/**
 * Linear burn-down: everyone who uses the item takes daily_use per day.
 * Simple on purpose. Learning (later pass) only tunes daily_use per home.
 */
export function stockOf(item: PantryItem, lowAlertDays: number, now = Date.now()): Stock {
  const perDay = item.daily_use * item.users_count;
  const elapsedDays = Math.max(0, (now - new Date(item.stocked_at).getTime()) / DAY_MS);
  const remaining = Math.max(0, item.quantity - perDay * elapsedDays);
  const exactDays = perDay > 0 ? remaining / perDay : Infinity;
  const daysLeft = Math.floor(exactDays);
  const full = item.capacity ?? item.quantity;
  const fraction = full > 0 ? Math.min(1, remaining / full) : 0;

  const tone: Stock['tone'] = remaining <= 0 ? 'out' : daysLeft <= Math.min(1, lowAlertDays) ? 'low' : daysLeft <= lowAlertDays + 1 ? 'soon' : 'plenty';
  return { remaining, daysLeft, fraction, tone };
}

export const isRunningLow = (s: Stock, lowAlertDays: number) => s.remaining <= 0 || s.daysLeft <= lowAlertDays;

/** Stock-level colours for the current theme (bars stay the same in light and dark). */
export function tones(c: Palette): Record<Stock['tone'], { text: string; tint: string; bar: string }> {
  return {
    out: { text: c.low, tint: c.lowTint, bar: '#F2555A' },
    low: { text: c.low, tint: c.lowTint, bar: '#F2555A' },
    soon: { text: c.soon, tint: c.soonTint, bar: '#FFB020' },
    plenty: { text: c.plenty, tint: c.plentyTint, bar: '#34C759' },
  };
}

/** "Finished", "Runs out today", "~1 day left", "~4 days left", "12 days" */
export function stockLabel(s: Stock, short = false): string {
  if (s.remaining <= 0) return 'Finished';
  if (s.daysLeft === 0) return 'Runs out today';
  if (short) return `${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'}`;
  return `~${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'} left`;
}

/**
 * "Lasts about" choices: day by day for two weeks, then the gaps people actually think in.
 * Occasional items (a curry packet, ketchup, detergent) are set this way: the pack runs out
 * in the chosen days, and daily_use is just quantity spread over them.
 */
export const LASTS_DAYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 21, 30, 45, 60, 90, 120, 180, 365];

/** Index of the choice closest to `days` (for prefilling from the current estimate). */
export function lastsIndex(days: number): number {
  let best = 0;
  LASTS_DAYS.forEach((d, i) => {
    if (Math.abs(d - days) < Math.abs(LASTS_DAYS[best] - days)) best = i;
  });
  return best;
}

/** "1 day", "10 days", "3 weeks", "1 month", "6 months", "1 year" */
export function lastsLabel(days: number): string {
  if (days >= 365) return '1 year';
  if (days === 45) return '1½ months';
  if (days >= 30) return `${days / 30} ${days === 30 ? 'month' : 'months'}`;
  if (days >= 21) return `${days / 7} weeks`;
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}
