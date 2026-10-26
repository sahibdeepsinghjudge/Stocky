// Web build: scheduled local reminders aren't available to web apps, so reminders stay
// a phone feature. Same API as notifications.ts so screens don't need to know.
import type { PantryItem } from '@/lib/stock';

export type ReminderPref = 'on' | 'off' | 'unset';

export const remindersSupported = false;

export function useReminderPref(): ReminderPref {
  return 'off';
}

export async function enableReminders(): Promise<boolean> {
  return false;
}

export async function disableReminders() {}

export function dismissReminderOffer() {}

export function useReminderSync(_items: PantryItem[], _lowAlertDays: number) {}

export function useReminderTaps(_open: (route: string) => void) {}
