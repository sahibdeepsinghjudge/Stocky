import { useEffect, useSyncExternalStore } from 'react';

import { supabase } from '@/lib/supabase';
import type { Unit } from '@/lib/units';

export type CatalogItem = {
  id: string;
  name: string;
  emoji: string;
  category: string;
  unit: Unit;
  count_noun: string | null;
  sizes: number[];
  daily_use: number;
  aliases: string[];
  active: boolean;
  updated_at: string;
};

export const CATEGORY_LABELS: Record<string, string> = {
  dairy: 'Dairy',
  staples: 'Staples',
  spices: 'Spices',
  drinks: 'Drinks',
  veggies: 'Veggies',
  fruits: 'Fruits',
  snacks: 'Snacks',
  cleaning: 'Cleaning',
  personal: 'Personal care',
};

// The catalog is global and changes rarely: keep a copy on the device and
// pull only rows changed since the last sync, at most every 12 hours.
const CACHE_KEY = 'stocky.catalog.v1';
const SYNC_EVERY_MS = 12 * 3_600_000;

type Cache = { items: CatalogItem[]; syncedAt: string | null; checkedAt: number };

function readCache(): Cache {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) return JSON.parse(raw) as Cache;
  } catch {}
  return { items: [], syncedAt: null, checkedAt: 0 };
}

let cache = readCache();
const listeners = new Set<() => void>();
let inFlight: Promise<void> | null = null;

function save(next: Cache) {
  cache = next;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((l) => l());
}

export function syncCatalog(force = false): Promise<void> {
  if (!force && cache.items.length && Date.now() - cache.checkedAt < SYNC_EVERY_MS) return Promise.resolve();
  inFlight ??= (async () => {
    try {
      let query = supabase.from('catalog_items').select('*').order('updated_at');
      if (cache.syncedAt) query = query.gt('updated_at', cache.syncedAt);
      const { data, error } = await query;
      if (error) return; // Keep the cached copy; try again next launch.
      const byId = new Map(cache.items.map((i) => [i.id, i]));
      for (const row of data as CatalogItem[]) {
        if (row.active) byId.set(row.id, row);
        else byId.delete(row.id);
      }
      const items = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
      const syncedAt = data.length ? (data[data.length - 1] as CatalogItem).updated_at : cache.syncedAt;
      save({ items, syncedAt, checkedAt: Date.now() });
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** Catalog from the device cache; refreshes in the background when stale. */
export function useCatalog(): CatalogItem[] {
  const items = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => cache.items,
  );
  useEffect(() => {
    syncCatalog();
  }, []);
  return items;
}
