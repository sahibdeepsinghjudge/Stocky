import { useSyncExternalStore } from 'react';

import { stockOf, type PantryItem } from '@/lib/stock';

// "Is the milk finished?" — asked in the app when an item has (by our estimate) run out
// and nobody has said so. "Not now" hides it on this phone for a day.

const KEY = 'stocky.nudge.snoozed';
const SNOOZE_MS = 24 * 3_600_000;
const MIN_AGE_MS = 12 * 3_600_000; // don't ask about something bought this morning

let snoozed: Record<string, number> = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
})();
const listeners = new Set<() => void>();

export function snoozeNudge(id: string) {
  snoozed = { ...snoozed, [id]: Date.now() + SNOOZE_MS };
  try {
    localStorage.setItem(KEY, JSON.stringify(snoozed));
  } catch {}
  listeners.forEach((l) => l());
}

function useSnoozed() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snoozed,
  );
}

/** Items to ask about, the longest-overdue first. */
export function useNudges(items: PantryItem[], lowAlertDays: number, now: number) {
  const hidden = useSnoozed();
  return items
    .filter((item) => {
      if ((hidden[item.id] ?? 0) > now) return false;
      if (now - new Date(item.stocked_at).getTime() < MIN_AGE_MS) return false;
      const s = stockOf(item, lowAlertDays, now);
      return s.remaining <= 0 || s.daysLeft === 0;
    })
    .map((item) => ({ item, expectedAt: new Date(item.stocked_at).getTime() + (item.quantity / (item.daily_use * item.users_count)) * 86_400_000 }))
    .sort((a, b) => a.expectedAt - b.expectedAt);
}
