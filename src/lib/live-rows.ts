import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';

export type LiveRows<T> = {
  rows: T[];
  /** True only on first load with nothing cached. */
  loading: boolean;
  refresh: () => Promise<void>;
  /** Show a row we just saved right away, before the realtime echo arrives. */
  upsertLocal: (row: T) => void;
  removeLocal: (id: string) => void;
};

/**
 * A home's rows from one table: shown instantly from the device cache, kept live with
 * Supabase Realtime, and re-fetched whenever the app comes back to the foreground.
 */
export function useLiveRows<T extends { id: string }>(table: string, householdId: string): LiveRows<T> {
  const cacheKey = `stocky.${table}.${householdId}`;
  const [rows, setRows] = useState<T[] | null>(() => {
    try {
      const raw = localStorage.getItem(cacheKey);
      return raw ? (JSON.parse(raw) as T[]) : null;
    } catch {
      return null;
    }
  });

  const apply = useCallback(
    (update: (prev: T[]) => T[]) => {
      setRows((prev) => {
        const next = update(prev ?? []);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [cacheKey],
  );

  const refresh = useCallback(async () => {
    const { data, error } = await supabase.from(table).select('*').eq('household_id', householdId);
    if (!error && data) apply(() => data as T[]);
  }, [table, householdId, apply]);

  useEffect(() => {
    supabase
      .from(table)
      .select('*')
      .eq('household_id', householdId)
      .then(({ data, error }) => {
        if (!error && data) apply(() => data as T[]);
      });
    const channel = supabase
      .channel(`${table}:${householdId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter: `household_id=eq.${householdId}` }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const id = (payload.old as Partial<T>).id;
          apply((prev) => prev.filter((r) => r.id !== id));
        } else {
          const row = payload.new as T;
          apply((prev) => [...prev.filter((r) => r.id !== row.id), row]);
        }
      })
      .subscribe();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      supabase.removeChannel(channel);
      sub.remove();
    };
  }, [table, householdId, refresh, apply]);

  const upsertLocal = useCallback((row: T) => apply((prev) => [...prev.filter((r) => r.id !== row.id), row]), [apply]);
  const removeLocal = useCallback((id: string) => apply((prev) => prev.filter((r) => r.id !== id)), [apply]);

  return { rows: rows ?? [], loading: rows === null, refresh, upsertLocal, removeLocal };
}
