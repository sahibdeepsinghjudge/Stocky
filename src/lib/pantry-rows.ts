import { useMemo } from 'react';

import { AISLE_EMOJI, AISLE_ORDER, categoryOf } from '@/lib/categorize';
import { CATEGORY_LABELS, useCatalog } from '@/lib/catalog';
import { isRunningLow, stockOf, type PantryItem, type Stock } from '@/lib/stock';
import { usePantry } from '@/providers/pantry';
import { useSession } from '@/providers/session';

export type PantryRow = { item: PantryItem; stock: Stock; category: string; aliases: string[] };

export type Shelf = {
  key: string;
  label: string;
  emoji: string;
  rows: PantryRow[];
  lowCount: number;
  /** Average fill across the shelf, 0–1. */
  fill: number;
};

export const shelfLabel = (key: string) => CATEGORY_LABELS[key] ?? 'Other';

/**
 * Every pantry item with its live stock estimate and aisle, most urgent first.
 * Hand-typed items get their aisle guessed from the name, so nothing is left without a shelf.
 */
export function usePantryRows() {
  const { household } = useSession();
  const { items, now } = usePantry();
  const catalog = useCatalog();
  const lowAlert = household?.low_alert_days ?? 2;

  const rows = useMemo<PantryRow[]>(() => {
    const byId = new Map(catalog.map((c) => [c.id, c]));
    return items
      .map((item) => {
        const c = item.catalog_id ? byId.get(item.catalog_id) : undefined;
        return { item, stock: stockOf(item, lowAlert, now), category: categoryOf(item, catalog), aliases: c?.aliases ?? [] };
      })
      .sort((a, b) => a.stock.remaining / a.item.daily_use / a.item.users_count - b.stock.remaining / b.item.daily_use / b.item.users_count);
  }, [items, catalog, lowAlert, now]);

  return { rows, lowAlert };
}

/** Rows grouped into aisle shelves, in shopping-aisle order. */
export function shelvesOf(rows: PantryRow[], lowAlert: number): Shelf[] {
  const byKey = new Map<string, PantryRow[]>();
  for (const r of rows) byKey.set(r.category, [...(byKey.get(r.category) ?? []), r]);
  const order: readonly string[] = AISLE_ORDER;
  return [...byKey.entries()]
    .sort(([a], [b]) => (order.indexOf(a) === -1 ? 99 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 99 : order.indexOf(b)))
    .map(([key, shelfRows]) => ({
      key,
      label: shelfLabel(key),
      emoji: AISLE_EMOJI[key] ?? AISLE_EMOJI.other,
      rows: shelfRows,
      lowCount: shelfRows.filter((r) => isRunningLow(r.stock, lowAlert)).length,
      fill: shelfRows.reduce((sum, r) => sum + r.stock.fraction, 0) / shelfRows.length,
    }));
}
