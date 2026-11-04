import { createContext, use, useCallback, useEffect, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import { setHomeLevel } from '@/lib/home-level';
import { useLiveRows } from '@/lib/live-rows';
import type { ShoppingItem } from '@/lib/shopping';
import { isRunningLow, stockOf, type PantryItem } from '@/lib/stock';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session';

type PantryState = {
  items: PantryItem[];
  /** True only on first load with nothing cached. */
  loading: boolean;
  /**
   * The pantry's clock for estimates: ticks on foreground / every 30 min, and stands still
   * at the moment usage was paused. Use it for every stockOf().
   */
  now: number;
  /** When usage was paused (away from home), or null while running. */
  pausedSince: number | null;
  /** Pause or resume usage for the whole home. */
  setPaused: (paused: boolean) => Promise<void>;
  refresh: () => Promise<void>;
  /** Show a row we just saved right away, before the realtime echo arrives. */
  upsertLocal: (row: PantryItem) => void;
  removeLocal: (id: string) => void;
  /** The home's shopping list, live too. */
  list: ReturnType<typeof useLiveRows<ShoppingItem>>;
};

const PantryContext = createContext<PantryState | null>(null);

/** The home's pantry and shopping list, cached on the device and kept live. */
export function PantryProvider({ householdId, pausedAt, children }: PropsWithChildren<{ householdId: string; pausedAt: string | null }>) {
  const pantry = useLiveRows<PantryItem>('pantry_items', householdId);
  const list = useLiveRows<ShoppingItem>('shopping_items', householdId);
  const { refresh: refreshAccount } = useSession();
  const [wallClock, setNow] = useState(() => Date.now());
  // Pausing feels instant: this phone shows the new state while the server catches up.
  // undefined = nothing pending; otherwise the paused-since time we expect the server to confirm.
  const [pendingPause, setPendingPause] = useState<number | null | undefined>(undefined);
  const serverPausedSince = pausedAt ? new Date(pausedAt).getTime() : null;
  const pausedSince = pendingPause !== undefined ? pendingPause : serverPausedSince;
  // While a resume is on its way, stock stays frozen until the server has moved every item's clock.
  const frozenAt = pendingPause === null ? serverPausedSince : pausedSince;
  const now = frozenAt === null ? wallClock : Math.min(wallClock, frozenAt);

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

  const refreshPantry = pantry.refresh;
  const setPaused = useCallback(
    async (paused: boolean) => {
      const at = Date.now();
      setPendingPause(paused ? at : null);
      try {
        const { error } = await supabase.rpc('set_usage_paused', { paused });
        if (error) throw error;
        // Resuming moved every item's clock on the server: load those, then let the server's state take over.
        await refreshPantry();
        await refreshAccount();
        setNow(Date.now());
      } finally {
        setPendingPause(undefined);
      }
    },
    [refreshPantry, refreshAccount],
  );

  return (
    <PantryContext
      value={{
        items: pantry.rows,
        loading: pantry.loading,
        now,
        pausedSince,
        setPaused,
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
