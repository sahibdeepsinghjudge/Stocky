// Streak arithmetic on local calendar days ("YYYY-MM-DD"). Pure, so it's unit-tested.

export function dayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

export type StreakInfo = {
  /** Days in a row up to today (or up to yesterday, if today isn't done yet: still alive). */
  current: number;
  best: number;
  activeToday: boolean;
};

export function computeStreak(days: Iterable<string>, today: string): StreakInfo {
  const set = new Set(days);
  const activeToday = set.has(today);
  // A streak survives until the end of today, so count back from yesterday if needed.
  let cursor = activeToday ? today : addDays(today, -1);
  let current = 0;
  while (set.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }

  let best = 0;
  for (const d of set) {
    if (set.has(addDays(d, -1))) continue; // only start counting at the first day of a run
    let run = 0;
    let c = d;
    while (set.has(c)) {
      run++;
      c = addDays(c, 1);
    }
    best = Math.max(best, run);
  }
  return { current, best: Math.max(best, current), activeToday };
}
