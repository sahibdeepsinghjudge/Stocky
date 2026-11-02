import { useEffect, useRef, type ReactNode } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Ease } from '@/constants/motion';

// Stocky's own tab icons (from the design), so the bar looks the same on iOS and Android.
// Selected icons get a soft fill in the brand tint.

type IconProps = { color: string; focused: boolean; size?: number };

export function PantryIcon({ color, focused, size = 26 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={7.5} y={2.5} width={9} height={3} rx={1} fill={focused ? color : 'none'} />
      <Rect x={5} y={5.5} width={14} height={16} rx={4} />
      <Path d="M5 13c3-1.5 5 1.5 7 0s4-1.5 7 0v4.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" fill={focused ? color : 'none'} fillOpacity={0.25} />
    </Svg>
  );
}

export function ListIcon({ color, focused, size = 26 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={focused ? 2.4 : 2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M10 6h10M10 12h10M10 18h10" />
      <Path d="M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5 2.5-2.5M3.5 18l1.5 1.5 2.5-2.5" />
    </Svg>
  );
}

export function SettingsIcon({ color, focused, size = 26 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M12 2.8l1.6 2.1 2.6-.5.9 2.5 2.5.9-.5 2.6 2.1 1.6-2.1 1.6.5 2.6-2.5.9-.9 2.5-2.6-.5L12 21.2l-1.6-2.1-2.6.5-.9-2.5-2.5-.9.5-2.6L2.8 12l2.1-1.6-.5-2.6 2.5-.9.9-2.5 2.6.5z" fill={focused ? color : 'none'} fillOpacity={0.25} />
      <Circle cx={12} cy={12} r={3} />
    </Svg>
  );
}

/** Wraps a tab icon: when its tab becomes selected it presses in and eases back up. */
export function TabIconMotion({ focused, children }: { focused: boolean; children: ReactNode }) {
  const scale = useSharedValue(1);
  const lift = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!focused) return;
    scale.set(withSequence(withTiming(0.84, { duration: 80, easing: Ease.out }), withTiming(1, { duration: 260, easing: Ease.out })));
    lift.set(withSequence(withTiming(2, { duration: 80, easing: Ease.out }), withTiming(0, { duration: 260, easing: Ease.out })));
  }, [focused, scale, lift]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }, { scale: scale.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
