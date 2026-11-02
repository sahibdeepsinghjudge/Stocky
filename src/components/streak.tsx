import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, Text } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Mascot } from '@/components/mascot';
import { PressableScale } from '@/components/pressable-scale';
import { feedback } from '@/lib/feedback';
import { clearCelebration, useStreak } from '@/lib/streak';
import { makeStyles, useTheme } from '@/providers/theme';

/** 🔥 pill for the Pantry header. Dims when today's update hasn't happened yet. */
export function StreakPill() {
  const styles = useStyles();
  const { current, activeToday } = useStreak();
  return (
    <PressableScale
      pressedScale={0.9}
      onPress={() => {
        feedback.chirp();
        router.push('/streak');
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`${current}-day streak${activeToday ? '' : ', update something today to keep it'}`}
      style={[styles.pill, !activeToday && styles.pillAtRisk]}>
      <Text style={[styles.flame, !activeToday && { opacity: 0.45 }]}>🔥</Text>
      <Text style={[styles.count, !activeToday && styles.countAtRisk]}>{current}</Text>
    </PressableScale>
  );
}

/** A little "streak extended" moment at the top of the app, the first update each day. */
export function StreakCelebration() {
  const { Type } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { celebrate } = useStreak();

  useEffect(() => {
    if (celebrate === null) return;
    const chirp = setTimeout(feedback.chirp, 800); // after any restock cheer
    const hide = setTimeout(clearCelebration, 3000);
    return () => {
      clearTimeout(chirp);
      clearTimeout(hide);
    };
  }, [celebrate]);

  if (celebrate === null) return null;
  const title = celebrate === 1 ? 'Streak started!' : `${celebrate}-day streak!`;
  return (
    <Animated.View entering={FadeInUp.duration(250)} exiting={FadeOutUp.duration(200)} style={[styles.toastWrap, { top: insets.top + 6 }]} pointerEvents="box-none">
      <Pressable
        onPress={() => {
          clearCelebration();
          router.push('/streak');
        }}
        style={styles.toast}
        accessibilityRole="button"
        accessibilityLiveRegion="polite">
        <Mascot size={36} mood="excited" fill={0.9} noShadow />
        <Text style={[Type.headline, styles.toastText]}>🔥 {title}</Text>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: Colors.soonTint, marginBottom: 6 },
  pillAtRisk: { backgroundColor: Colors.field },
  flame: { fontSize: 16 },
  count: { fontSize: 15, fontWeight: '800', color: Colors.soon },
  countAtRisk: { color: Colors.inkSecondary },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 100 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.card,
    borderRadius: 24,
    paddingLeft: 8,
    paddingRight: 16,
    paddingVertical: 6,
    boxShadow: '0 6px 20px rgba(0,0,0,0.18)',
  },
  toastText: { color: Colors.ink },
}));
