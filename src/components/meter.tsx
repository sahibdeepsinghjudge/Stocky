import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { makeStyles } from '@/providers/theme';

/** Stock meter; animates when the level changes (e.g. after a restock). */
export function Meter({ fraction, color }: { fraction: number; color: string }) {
  const styles = useStyles();
  const level = useSharedValue(0);
  useEffect(() => {
    level.set(withTiming(Math.max(0.04, Math.min(1, fraction)), { duration: 450, easing: Easing.out(Easing.cubic) }));
  }, [fraction, level]);
  const fill = useAnimatedStyle(() => ({ width: `${level.value * 100}%` }));

  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, { backgroundColor: color }, fill]} />
    </View>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: Colors.track, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
}));
