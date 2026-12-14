// The app's stock math, for the server. Keep in step with src/lib/stock.ts,
// src/lib/learning.ts and src/lib/units.ts (Edge Functions can't import from src/).

export type Unit = 'g' | 'ml' | 'pcs';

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
  capacity: number | null;
  updated_at: string;
};

export type CatalogItem = {
  id: string;
  name: string;
  emoji: string;
  unit: Unit;
  count_noun: string | null;
  daily_use: number;
  aliases: string[];
};

export type Home = {
  id: string;
  name: string;
  people_count: number;
  low_alert_days: number;
  paused_at: string | null;
};

export const DAY_MS = 86_400_000;

/** Days of use a custom item is assumed to last when nobody says (the app's default too). */
export const CUSTOM_DAYS_DEFAULT = 7;

/** The pantry clock: frozen while the home has paused usage (away from home). */
export const pantryNow = (home: Home, now = Date.now()) => (home.paused_at ? Math.min(now, new Date(home.paused_at).getTime()) : now);

export type Stock = {
  remaining: number;
  daysLeft: number;
  fraction: number;
  tone: 'out' | 'low' | 'soon' | 'plenty';
};

export function stockOf(item: PantryItem, lowAlertDays: number, now: number): Stock {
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

export const isRunningLow = (s: Stock, withinDays: number) => s.remaining <= 0 || s.daysLeft <= withinDays;

export const LEARNING = { minDays: 0.5, firstWeight: 0.5, weight: 0.3, maxFactor: 4, lateFinishGraceDays: 1 } as const;

export function observedDailyUse(item: PantryItem, actualRemaining: number, now: number): number | null {
  const days = (now - new Date(item.stocked_at).getTime()) / DAY_MS;
  if (days < LEARNING.minDays) return null;
  const used = item.quantity - actualRemaining;
  if (used <= 0) return null;
  const users = Math.max(1, item.users_count);
  const predictedDays = item.quantity / (item.daily_use * users);
  if (actualRemaining <= 0 && days - predictedDays > LEARNING.lateFinishGraceDays) return null;
  return used / days / users;
}

export function learnDailyUse(current: number, observed: number, learnedCount: number): number {
  const capped = Math.min(current * LEARNING.maxFactor, Math.max(current / LEARNING.maxFactor, observed));
  const w = learnedCount === 0 ? LEARNING.firstWeight : LEARNING.weight;
  return current * (1 - w) + capped * w;
}

const trim = (n: number) => String(Math.round(n * 10) / 10);

function noun(countNoun: string | null, n: number): string {
  if (!countNoun) return n === 1 ? 'pc' : 'pcs';
  const [one, many] = countNoun.split('|');
  return n === 1 ? one : (many ?? `${one}s`);
}

/** 1500 g → "1.5 kg", 2000 ml → "2 L", 6 pcs (egg) → "6 eggs" */
export function formatAmount(amount: number, unit: Unit, countNoun: string | null = null): string {
  if (unit === 'pcs') {
    const n = Math.round(amount * 10) / 10;
    return `${trim(n)} ${noun(countNoun, n)}`;
  }
  if (amount >= 1000) return `${trim(amount / 1000)} ${unit === 'g' ? 'kg' : 'L'}`;
  return `${Math.round(amount)} ${unit}`;
}

/** Units people say, turned into the base unit the pantry stores. */
export const INPUT_UNITS = ['g', 'kg', 'ml', 'l', 'pcs'] as const;
export type InputUnit = (typeof INPUT_UNITS)[number];

export function toBase(amount: number, unit: InputUnit): { amount: number; unit: Unit } {
  if (unit === 'kg') return { amount: amount * 1000, unit: 'g' };
  if (unit === 'l') return { amount: amount * 1000, unit: 'ml' };
  return { amount, unit };
}

export const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
