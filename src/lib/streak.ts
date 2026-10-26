import { useSyncExternalStore } from 'react';

import { computeStreak, dayKey, addDays, type StreakInfo } from '@/lib/streak-math';
import { supabase } from '@/lib/supabase';

// Your daily streak: any grocery update (add, restock, finished, list changes) counts for the day.
// Kept on the device for instant display and synced to Supabase so it follows you across phones.

type State = { userId: string | null; days: string[]; celebrate: number | null };
let state: State = { userId: null, days: [], celebrate: null };
const listeners = new Set<() => void>();
const cacheKey = (userId: string) => `stocky.streak.${userId}`;

function set(next: Partial<State>) {
  state = { ...state, ...next };
  if (state.userId) {
    try {
      localStorage.setItem(cacheKey(state.userId), JSON.stringify(state.days));
    } catch {}
  }
  listeners.forEach((l) => l());
}

export async function loadStreak(userId: string) {
  let cached: string[] = [];
  try {
    cached = JSON.parse(localStorage.getItem(cacheKey(userId)) ?? '[]') as string[];
  } catch {}
  set({ userId, days: cached, celebrate: null });
  const since = addDays(dayKey(new Date()), -400);
  const { data } = await supabase.from('activity_days').select('day').eq('user_id', userId).gte('day', since);
  if (data && state.userId === userId) set({ days: [...new Set([...state.days, ...data.map((r) => r.day as string)])] });
}

/** Call after any grocery update. The first one each day extends the streak (and celebrates it). */
export function recordActivity() {
  if (!state.userId) return;
  const today = dayKey(new Date());
  if (state.days.includes(today)) return;
  const days = [...state.days, today];
  set({ days, celebrate: computeStreak(days, today).current });
  supabase
    .from('activity_days')
    .upsert({ day: today }, { onConflict: 'user_id,day', ignoreDuplicates: true })
    .then(() => {});
}

export function clearCelebration() {
  set({ celebrate: null });
}

export function useStreak(): StreakInfo & { days: string[]; celebrate: number | null; today: string } {
  const s = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
  const today = dayKey(new Date());
  return { ...computeStreak(s.days, today), days: s.days, celebrate: s.celebrate, today };
}
