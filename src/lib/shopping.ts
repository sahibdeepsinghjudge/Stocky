import type { CatalogItem } from '@/lib/catalog';
import { addStock } from '@/lib/pantry-actions';
import { stockOf, type PantryItem } from '@/lib/stock';
import { supabase } from '@/lib/supabase';
import type { Unit } from '@/lib/units';
import { recordActivity } from '@/lib/streak';

export type ShoppingItem = {
  id: string;
  household_id: string;
  pantry_item_id: string | null;
  catalog_id: string | null;
  name: string;
  emoji: string | null;
  unit: Unit;
  count_noun: string | null;
  amount: number;
  done: boolean;
  created_at: string;
};

const defaultPack = (c: CatalogItem) => c.sizes[Math.min(1, c.sizes.length - 1)];

/** What to put on the list for a pantry item: the same pack as last time. */
export function listEntryFor(item: PantryItem, catalog?: CatalogItem) {
  return {
    pantry_item_id: item.id,
    catalog_id: item.catalog_id,
    name: item.name,
    emoji: item.emoji,
    unit: item.unit,
    count_noun: item.count_noun,
    amount: item.capacity ?? (catalog ? defaultPack(catalog) : item.quantity) ?? 1,
  };
}

export function listEntryForCatalog(c: CatalogItem, amount = defaultPack(c)) {
  return { pantry_item_id: null, catalog_id: c.id, name: c.name, emoji: c.emoji, unit: c.unit, count_noun: c.count_noun, amount };
}

type Entry = ReturnType<typeof listEntryForCatalog> | ReturnType<typeof listEntryFor> | { pantry_item_id: null; catalog_id: null; name: string; emoji: null; unit: Unit; count_noun: null; amount: number };

export async function addToList(householdId: string, entry: Entry): Promise<ShoppingItem> {
  const { data, error } = await supabase
    .from('shopping_items')
    .insert({ ...entry, household_id: householdId })
    .select()
    .single();
  if (error) throw error;
  recordActivity();
  return data as ShoppingItem;
}

export async function setDone(row: ShoppingItem, done: boolean): Promise<ShoppingItem> {
  const { data, error } = await supabase.from('shopping_items').update({ done }).eq('id', row.id).select().single();
  if (error) throw error;
  if (done) recordActivity();
  return data as ShoppingItem;
}

/** Change how much (or, for hand-typed items, which unit) to buy. */
export async function updateEntry(row: ShoppingItem, patch: Partial<Pick<ShoppingItem, 'amount' | 'unit'>>): Promise<ShoppingItem> {
  const { data, error } = await supabase.from('shopping_items').update(patch).eq('id', row.id).select().single();
  if (error) throw error;
  return data as ShoppingItem;
}

export async function removeFromList(row: ShoppingItem): Promise<void> {
  const { error } = await supabase.from('shopping_items').delete().eq('id', row.id);
  if (error) throw error;
}

/**
 * "Done shopping": every ticked item goes into the pantry (topping up what's left, or as a new
 * item), then leaves the list. Items are processed one by one so a failure keeps the rest ticked.
 */
export async function finishShopping(opts: {
  householdId: string;
  lowAlertDays: number;
  peopleCount: number;
  /** The pantry's clock (frozen while usage is paused). */
  now: number;
  bought: ShoppingItem[];
  pantry: PantryItem[];
  catalog: CatalogItem[];
  onRestocked: (row: PantryItem, listId: string) => void;
}): Promise<number> {
  let count = 0;
  for (const entry of opts.bought) {
    const existing =
      opts.pantry.find((p) => p.id === entry.pantry_item_id) ??
      (entry.catalog_id ? opts.pantry.find((p) => p.catalog_id === entry.catalog_id) : opts.pantry.find((p) => !p.catalog_id && p.name.toLowerCase() === entry.name.toLowerCase()));
    const catalog = entry.catalog_id ? opts.catalog.find((c) => c.id === entry.catalog_id) : undefined;
    const users = existing?.users_count ?? opts.peopleCount;
    const row = await addStock({
      householdId: opts.householdId,
      existing,
      remaining: existing ? stockOf(existing, opts.lowAlertDays, opts.now).remaining : 0,
      catalog,
      // Untracked items: assume a pack lasts about a week until the home teaches us otherwise.
      custom: catalog ? undefined : { name: entry.name, unit: entry.unit, dailyUse: entry.amount / (7 * users) },
      amount: entry.amount,
      users,
    });
    await removeFromList(entry);
    opts.onRestocked(row, entry.id);
    count++;
  }
  return count;
}
