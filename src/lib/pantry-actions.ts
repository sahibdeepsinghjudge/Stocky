import type { CatalogItem } from '@/lib/catalog';
import { learnDailyUse, observedDailyUse } from '@/lib/learning';
import type { PantryItem } from '@/lib/stock';
import { supabase } from '@/lib/supabase';
import type { Unit } from '@/lib/units';
import { recordActivity } from '@/lib/streak';

export type NewStock = {
  householdId: string;
  /** The row already in the pantry for this item, if any (then this is a restock). */
  existing?: PantryItem;
  /** Estimated amount left on the existing row right now. */
  remaining?: number;
  catalog?: CatalogItem;
  /** For items not in the catalog. */
  custom?: { name: string; unit: Unit; dailyUse: number };
  amount: number;
  users: number;
  /** Set when the user picked "Lasts about N days": replaces the guessed per-person rate. */
  dailyUse?: number;
};

/**
 * Add groceries. A restock tops up what's left (remaining + bought) and restarts the clock,
 * so the estimate never jumps backwards. Every add is logged for the learning step.
 */
export async function addStock(input: NewStock): Promise<PantryItem> {
  const { householdId, existing, catalog, custom, amount, users, dailyUse } = input;
  const now = new Date().toISOString();
  const override = dailyUse !== undefined ? { daily_use: dailyUse } : {};

  let row: PantryItem;
  if (existing) {
    const { data, error } = await supabase
      .from('pantry_items')
      .update({ quantity: (input.remaining ?? 0) + amount, capacity: (input.remaining ?? 0) + amount, stocked_at: now, users_count: users, ...override })
      .eq('id', existing.id)
      .select()
      .single();
    if (error) throw error;
    row = data as PantryItem;
  } else {
    const base = catalog
      ? { catalog_id: catalog.id, name: catalog.name, emoji: catalog.emoji, unit: catalog.unit, count_noun: catalog.count_noun, daily_use: catalog.daily_use }
      : { catalog_id: null, name: custom!.name, emoji: null, unit: custom!.unit, count_noun: null, daily_use: custom!.dailyUse };
    const { data, error } = await supabase
      .from('pantry_items')
      .insert({ ...base, ...override, household_id: householdId, quantity: amount, capacity: amount, stocked_at: now, users_count: users })
      .select()
      .single();
    if (error) throw error;
    row = data as PantryItem;
  }

  // History is best-effort: the stock itself is already saved.
  await supabase.from('pantry_events').insert({ household_id: householdId, pantry_item_id: row.id, kind: 'stocked', quantity: amount });
  recordActivity();
  return row;
}

export type LevelResult = { row: PantryItem; before: number; observed: number | null };

/**
 * Someone told us what's really left ("Finished", "Almost out", "About half").
 * That's the learning signal: compare with what was bought since stocked_at, nudge daily_use,
 * then restart the burn-down from the true amount.
 */
export async function setLevel(item: PantryItem, actualRemaining: number, now = Date.now()): Promise<LevelResult> {
  // `now` is the pantry clock, so days spent paused don't count as days of use.
  const observed = item.auto_learn ? observedDailyUse(item, actualRemaining, now) : null;
  const daily_use = observed !== null ? learnDailyUse(item.daily_use, observed, item.learned_count) : item.daily_use;
  const { data, error } = await supabase
    .from('pantry_items')
    .update({
      quantity: actualRemaining,
      stocked_at: new Date().toISOString(),
      daily_use,
      learned_count: item.learned_count + (observed !== null ? 1 : 0),
    })
    .eq('id', item.id)
    .select()
    .single();
  if (error) throw error;
  await supabase.from('pantry_events').insert({
    household_id: item.household_id,
    pantry_item_id: item.id,
    kind: actualRemaining <= 0 ? 'finished' : 'adjusted',
    quantity: actualRemaining,
    observed_daily_use: observed,
  });
  recordActivity();
  return { row: data as PantryItem, before: item.daily_use, observed };
}

/** Undo a level change: put the stock and learning back exactly as they were. */
export async function restoreItem(prev: PantryItem): Promise<PantryItem> {
  const { data, error } = await supabase
    .from('pantry_items')
    .update({ quantity: prev.quantity, stocked_at: prev.stocked_at, daily_use: prev.daily_use, learned_count: prev.learned_count })
    .eq('id', prev.id)
    .select()
    .single();
  if (error) throw error;
  return data as PantryItem;
}

/**
 * Manual edits (people, per-person use, learning on/off). The burn-down restarts from
 * what's left now, so a change only affects the future, never the past.
 */
export async function updateUsage(
  item: PantryItem,
  remaining: number,
  patch: Partial<Pick<PantryItem, 'daily_use' | 'users_count' | 'auto_learn'>>,
): Promise<PantryItem> {
  const rebase = patch.daily_use !== undefined || patch.users_count !== undefined;
  const { data, error } = await supabase
    .from('pantry_items')
    .update({ ...patch, ...(rebase ? { quantity: remaining, stocked_at: new Date().toISOString() } : {}) })
    .eq('id', item.id)
    .select()
    .single();
  if (error) throw error;
  return data as PantryItem;
}

export async function removeItem(item: PantryItem): Promise<void> {
  const { error } = await supabase.from('pantry_items').delete().eq('id', item.id);
  if (error) throw error;
}

/** "Runs out around Thu, 29 Oct": the Add sheet shows this under "Lasts about". */
export function runsOutText(totalAmount: number, dailyUse: number, users: number): string {
  const days = totalAmount / (dailyUse * Math.max(1, users));
  if (!Number.isFinite(days) || days <= 0) return '';
  if (days < 1) return 'Runs out today';
  const date = new Date(Date.now() + days * 86_400_000);
  const format: Intl.DateTimeFormatOptions = days < 300 ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' };
  return `Runs out around ${date.toLocaleDateString('en-IN', format)}`;
}

/** "Lasts about 5 days · until Thursday" */
export function estimateText(totalAmount: number, dailyUse: number, users: number): string {
  const days = totalAmount / (dailyUse * Math.max(1, users));
  if (!Number.isFinite(days) || days <= 0) return '';
  if (days < 1) return 'Lasts less than a day';
  if (days >= 60) return `Lasts about ${Math.round(days / 30)} months`;
  if (days >= 14) return `Lasts about ${Math.round(days / 7)} weeks`;
  const whole = Math.round(days * 2) / 2;
  const label = Number.isInteger(whole) ? String(whole) : `${Math.floor(whole)}½`;
  const until = new Date(Date.now() + days * 86_400_000).toLocaleDateString('en-IN', { weekday: 'long' });
  return `Lasts about ${label} ${whole <= 1 ? 'day' : 'days'} · until ${until}`;
}
