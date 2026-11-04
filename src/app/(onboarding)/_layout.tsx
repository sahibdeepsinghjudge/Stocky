import { Stack } from 'expo-router';

import { onboardingStep, useSession } from '@/providers/session';
import { useTheme } from '@/providers/theme';

const STEPS = ['name', 'start', 'create', 'join', 'plan', 'invite', 'ready'] as const;

export default function OnboardingLayout() {
  const { Colors } = useTheme();
  const { profile, household, role } = useSession();

  // Resume where someone left off if they quit halfway. The first screen listed is the one the stack opens on.
  const resumeAt = onboardingStep(profile, household, role);
  const ordered = [resumeAt, ...STEPS.filter((s) => s !== resumeAt)];

  return (
    <Stack screenOptions={{ headerShown: false, animation: 'ios_from_right', contentStyle: { backgroundColor: Colors.ground } }}>
      {ordered.map((name) => (
        // Once the home exists there's no going back to create/join it.
        <Stack.Screen key={name} name={name} options={{ gestureEnabled: !['plan', 'invite', 'ready'].includes(name) }} />
      ))}
    </Stack>
  );
}
