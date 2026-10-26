import { createContext, use, useEffect, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import { setHomeLevel } from '@/lib/home-level';
import { useLiveRows } from '@/lib/live-rows';
import type { ShoppingItem } from '@/lib/shopping';
import { isRunningLow, stockOf, type PantryItem } from '@/lib/stock';

type PantryState = {
  items: PantryItem[];
  /** True only on first load with nothing cached. */
  loading: boolean;
  /** Ticks on foreground / every 30 min so estimates stay current. */
  now: number;
  refresh: () => Promise<void>;
  /** Show a row we just saved right away, before the realtime echo arrives. */
  upsertLocal: (row: PantryItem) => void;
  removeLocal: (id: string) => void;
  /** The home's shopping list, live too. */
  list: ReturnType<typeof useLiveRows<ShoppingItem>>;
};

const PantryContext = createContext<PantryState | null>(null);

/** The home's pantry and shopping list, cached on the device and kept live. */
export function PantryProvider({ householdId, children }: PropsWithChildren<{ householdId: string }>) {
  const pantry = useLiveRows<PantryItem>('pantry_items', householdId);
  const list = useLiveRows<ShoppingItem>('shopping_items', householdId);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    const timer = setInterval(() => setNow(Date.now()), 30 * 60_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  // Feed the brand-bar jar: average fill across the pantry, rounded so it doesn't twitch.
  useEffect(() => {
    const stocks = pantry.rows.map((i) => stockOf(i, 2, now));
    const fill = stocks.length ? stocks.reduce((sum, s) => sum + s.fraction, 0) / stocks.length : 0.1;
    setHomeLevel({ fill: Math.round(fill * 10) / 10, lowCount: stocks.filter((s) => isRunningLow(s, 2)).length });
    return () => setHomeLevel(null);
  }, [pantry.rows, now]);

  return (
    <PantryContext
      value={{
        items: pantry.rows,
        loading: pantry.loading,
        now,
        refresh: pantry.refresh,
        upsertLocal: pantry.upsertLocal,
        removeLocal: pantry.removeLocal,
        list,
      }}>
      {children}
    </PantryContext>
  );
}

export function usePantry() {
  const value = use(PantryContext);
  if (!value) throw new Error('usePantry must be used inside <PantryProvider>');
  return value;
}
