import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { planReminders } from '@/lib/reminders';
import type { PantryItem } from '@/lib/stock';

// Local notifications only: each phone schedules its own from the shared pantry.
// No push server, so reminders cost nothing to run.

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export const remindersSupported = true;

const CHANNEL = 'reminders';
const PREF_KEY = 'stocky.reminders';

/** 'on' | 'off' (said no or turned off) | 'unset' (never asked: show the opt-in card). */
export type ReminderPref = 'on' | 'off' | 'unset';

let pref: ReminderPref = (() => {
  try {
    const v = localStorage.getItem(PREF_KEY);
    return v === 'on' || v === 'off' ? v : 'unset';
  } catch {
    return 'unset';
  }
})();
const listeners = new Set<() => void>();

function setPref(next: ReminderPref) {
  pref = next;
  try {
    localStorage.setItem(PREF_KEY, next);
  } catch {}
  listeners.forEach((l) => l());
}

export function useReminderPref(): ReminderPref {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pref,
  );
}

async function hasPermission() {
  const status = await Notifications.getPermissionsAsync();
  return status.granted || status.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}

/** Ask only when someone chooses to turn reminders on. Returns false if the system said no. */
export async function enableReminders(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Running low reminders', importance: AndroidImportance.DEFAULT });
  }
  let granted = await hasPermission();
  if (!granted) {
    const next = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: false } });
    granted = next.granted || next.ios?.status === IosAuthorizationStatus.PROVISIONAL;
  }
  setPref(granted ? 'on' : 'off');
  return granted;
}

export async function disableReminders() {
  setPref('off');
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export function dismissReminderOffer() {
  setPref('off');
}

/** Replace all scheduled reminders with a fresh plan from the current pantry. */
async function sync(items: PantryItem[], lowAlertDays: number) {
  if (pref !== 'on' || !(await hasPermission())) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const r of planReminders(items, lowAlertDays)) {
    await Notifications.scheduleNotificationAsync({
      content: { title: r.title, body: r.body, data: { route: r.route } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.date, channelId: CHANNEL },
    });
  }
}

/** Keeps this phone's reminders in step with the pantry (debounced; also on foreground). */
export function useReminderSync(items: PantryItem[], lowAlertDays: number) {
  const current = useReminderPref();
  useEffect(() => {
    const t = setTimeout(() => sync(items, lowAlertDays).catch(() => {}), 1500);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') sync(items, lowAlertDays).catch(() => {});
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [items, lowAlertDays, current]);
}

/** Opens the screen a tapped reminder points at. */
export function useReminderTaps(open: (route: string) => void) {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const route = last.notification.request.content.data?.route;
    if (typeof route === 'string') open(route);
    Notifications.clearLastNotificationResponseAsync();
  }, [last, open]);
}
