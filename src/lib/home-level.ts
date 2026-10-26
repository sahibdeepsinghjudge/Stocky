import { useSyncExternalStore } from 'react';

// How stocked the home is overall (0–1), so the jar in the brand bar can show it.
// null = not in a home yet (welcome, onboarding).

type Level = { fill: number; lowCount: number } | null;

let level: Level = null;
const listeners = new Set<() => void>();

export function setHomeLevel(next: Level) {
  if (next?.fill === level?.fill && next?.lowCount === level?.lowCount) return;
  level = next;
  listeners.forEach((l) => l());
}

export function useHomeLevel(): Level {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => level,
  );
}
