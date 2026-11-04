import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Duration, Ease } from '@/constants/motion';
import { makeStyles, useTheme } from '@/providers/theme';

type Props = {
  value: boolean;
  /** Runs after the switch has already flipped on screen; it may be slow or async. */
  onValueChange: (value: boolean) => void;
  accessibilityLabel?: string;
};

const WIDTH = 51;
const HEIGHT = 31;
const THUMB = 27;
const TRAVEL = WIDTH - THUMB - 4;
const SLIDE = { duration: Duration.base, easing: Ease.out };

/**
 * One switch that looks the same on iOS, Android and web. Tap it or slide the thumb: it flips on the
 * UI thread straight away and holds that position, whatever the work behind it is doing. If the
 * parent's value later changes (say, permission was refused) it slides back to match.
 */
export function Toggle({ value, onValueChange, accessibilityLabel }: Props) {
  const { Colors } = useTheme();
  const styles = useStyles();
  const [on, setOn] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  if (lastValue !== value) {
    setLastValue(value);
    setOn(value);
  }

  const progress = useSharedValue(value ? 1 : 0);
  const pressed = useSharedValue(0);
  const dragStart = useSharedValue(0);

  useEffect(() => {
    progress.set(withTiming(on ? 1 : 0, SLIDE));
  }, [on, progress]);

  const flip = (next: boolean) => {
    if (next === on) return;
    setOn(next);
    // Let the thumb get going before any app-wide work starts.
    requestAnimationFrame(() => onValueChange(next));
  };

  const pan = usePanGesture({
    activeOffsetX: [-4, 4],
    failOffsetY: [-12, 12],
    onActivate: () => {
      'worklet';
      dragStart.set(progress.get());
      pressed.set(withTiming(1, { duration: Duration.press, easing: Ease.out }));
    },
    onUpdate: (e) => {
      'worklet';
      progress.set(Math.min(1, Math.max(0, dragStart.get() + e.translationX / TRAVEL)));
    },
    onDeactivate: (e) => {
      'worklet';
      const next = progress.get() + e.velocityX / TRAVEL / 12 > 0.5;
      progress.set(withTiming(next ? 1 : 0, SLIDE));
      pressed.set(withTiming(0, { duration: Duration.release, easing: Ease.out }));
      scheduleOnRN(flip, next);
    },
  });

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1], [Colors.track, Colors.brand]),
  }));
  // The thumb stretches a touch while held, like the system switch, then settles (no bounce).
  const thumbStyle = useAnimatedStyle(() => {
    const stretch = pressed.get() * 5;
    return {
      width: THUMB + stretch,
      transform: [{ translateX: progress.get() * (TRAVEL - stretch) }],
      boxShadow: `0 ${interpolate(pressed.get(), [0, 1], [2, 3])}px 4px rgba(0, 0, 0, 0.18)`,
    };
  });

  return (
    <GestureDetector gesture={pan}>
      <Pressable
        onPress={() => flip(!on)}
        onPressIn={() => pressed.set(withTiming(1, { duration: Duration.press, easing: Ease.out }))}
        onPressOut={() => pressed.set(withTiming(0, { duration: Duration.release, easing: Ease.out }))}
        hitSlop={8}
        accessibilityRole="switch"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ checked: on }}>
        <Animated.View style={[styles.track, trackStyle]}>
          <Animated.View style={[styles.thumb, thumbStyle]} />
        </Animated.View>
      </Pressable>
    </GestureDetector>
  );
}

const useStyles = makeStyles(() => ({
  track: { width: WIDTH, height: HEIGHT, borderRadius: HEIGHT / 2, padding: 2, justifyContent: 'center' },
  thumb: {
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: '#FFFFFF',
  },
}));
