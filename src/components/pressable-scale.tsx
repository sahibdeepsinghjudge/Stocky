import type { ComponentProps } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Duration, Ease } from '@/constants/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<ComponentProps<typeof Pressable>, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** How far it dips on touch-down. Small targets (pills, chips) can dip more. */
  pressedScale?: number;
};

/** A Pressable that dips on touch-down and eases back on release (no overshoot), on the UI thread. */
export function PressableScale({ style, pressedScale = 0.94, onPressIn, onPressOut, ...rest }: Props) {
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        scale.set(withTiming(pressedScale, { duration: Duration.press, easing: Ease.out }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withTiming(1, { duration: Duration.release, easing: Ease.out }));
        onPressOut?.(e);
      }}
      style={[style, pressStyle]}
    />
  );
}
