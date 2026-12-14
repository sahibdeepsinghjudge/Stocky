import { router, Stack, type Href } from 'expo-router';
import { useCallback, useEffect } from 'react';

import { useReminderSync, useReminderTaps } from '@/lib/notifications';
import { loadStreak } from '@/lib/streak';
import { StreakCelebration } from '@/components/streak';
import { PantryProvider, usePantry } from '@/providers/pantry';
import { useSession } from '@/providers/session';
import { useTheme } from '@/providers/theme';
import { refreshSubscription } from '@/lib/purchases';

export default function AppLayout() {
  const { Colors } = useTheme();
  const { household, session, refresh } = useSession();
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    loadStreak(userId).catch(() => {});
  }, [userId]);

  // Backup for the renewal webhook: the buyer's phone re-checks a subscription near its end.
  useEffect(() => {
    if (userId && household) refreshSubscription(household, userId).then((changed) => {
        if (changed) refresh();
      });
  }, [userId, household, refresh]);
  if (!household) return null;

  return (
    <PantryProvider householdId={household.id} pausedAt={household.paused_at}>
      <Reminders lowAlertDays={household.low_alert_days} />
      <Stack screenOptions={{ headerShown: false, animation: 'ios_from_right', contentStyle: { backgroundColor: Colors.ground } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="item/[id]" options={{ gestureEnabled: true, fullScreenGestureEnabled: true }} />
        <Stack.Screen name="shelf/[id]" options={{ gestureEnabled: true, fullScreenGestureEnabled: true }} />
        <Stack.Screen name="add" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.92], sheetCornerRadius: 28 }} />
        <Stack.Screen name="details" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.92], sheetCornerRadius: 28 }} />
        <Stack.Screen name="streak" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.92], sheetCornerRadius: 28 }} />
        <Stack.Screen name="unlock" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.92], sheetCornerRadius: 28 }} />
        <Stack.Screen name="subscription" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.92], sheetCornerRadius: 28 }} />
        <Stack.Screen name="refer" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.92], sheetCornerRadius: 28 }} />
        <Stack.Screen name="connect-claude" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.92], sheetCornerRadius: 28 }} />
      </Stack>
      <StreakCelebration />
    </PantryProvider>
  );
}

const NO_ITEMS: ReturnType<typeof usePantry>['items'] = [];

/** Schedules this phone's reminders and routes taps on them. Renders nothing. */
function Reminders({ lowAlertDays }: { lowAlertDays: number }) {
  const { items, pausedSince } = usePantry();
  // Paused: nothing runs out, so nothing to remind about (an empty plan clears scheduled ones).
  useReminderSync(pausedSince === null ? items : NO_ITEMS, lowAlertDays);
  useReminderTaps(useCallback((route: string) => router.push(route as Href), []));
  return null;
}
