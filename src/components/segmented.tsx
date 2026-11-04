import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Duration, Ease } from '@/constants/motion';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/providers/theme';

type Option<T> = { value: T; label: string };

type Props<T> = {
  options: readonly Option<T>[];
  value: T;
  /** Called once the thumb has landed. Do slow work (network, theme swaps) here: the UI never waits on it. */
  onChange: (value: T) => void;
  /**
   * Wait for the slide to finish before calling onChange. Use when onChange re-renders the whole app
   * (like switching light/dark), so that work can't stutter the thumb mid-slide.
   */
  settleFirst?: boolean;
  accessibilityLabel?: string;
};

const PAD = 2;
const SLIDE = { duration: Duration.move, easing: Ease.out };

/**
 * A segmented control whose thumb you can tap or drag. It answers on the UI thread straight away
 * and keeps its own idea of the selection, so a slow save never makes it feel stuck.
 */
export function Segmented<T extends string | number>({ options, value, onChange, settleFirst, accessibilityLabel }: Props<T>) {
  const styles = useStyles();
  const count = options.length;
  const [selected, setSelected] = useState(value);
  // Follow the parent when it changes for its own reasons (another phone, a failed save rolling back).
  const [lastValue, setLastValue] = useState(value);
  if (lastValue !== value) {
    setLastValue(value);
    setSelected(value);
  }
  const index = Math.max(0, options.findIndex((o) => o.value === selected));

  const segment = useSharedValue(0);
  const position = useSharedValue(index);
  const dragStart = useSharedValue(0);
  const hovered = useSharedValue(index);

  useEffect(() => {
    position.set(withTiming(index, SLIDE));
    hovered.set(index);
  }, [index, position, hovered]);

  const choose = (i: number, withHaptic = true) => {
    const next = options[i];
    if (!next || next.value === selected) return;
    setSelected(next.value);
    if (withHaptic) haptic.select();
    if (settleFirst) setTimeout(() => onChange(next.value), Duration.move);
    else onChange(next.value);
  };
  // Dragging already ticked as it passed each stop; landing doesn't need another.
  const land = (i: number) => choose(i, false);
  const tick = () => haptic.select();

  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    failOffsetY: [-14, 14],
    onActivate: () => {
      'worklet';
      dragStart.set(position.get());
    },
    onUpdate: (e) => {
      'worklet';
      const w = segment.get();
      if (!w) return;
      const next = Math.min(count - 1, Math.max(0, dragStart.get() + e.translationX / w));
      position.set(next);
      const near = Math.round(next);
      if (near !== hovered.get()) {
        hovered.set(near);
        scheduleOnRN(tick);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      const w = segment.get() || 1;
      // A flick carries on a little: project the release velocity before picking the nearest stop.
      const projected = position.get() + (e.velocityX / w) * 0.08;
      const target = Math.min(count - 1, Math.max(0, Math.round(projected)));
      position.set(withTiming(target, SLIDE));
      scheduleOnRN(land, target);
    },
  });
  const thumbStyle = useAnimatedStyle(() => ({
    width: segment.get(),
    transform: [{ translateX: position.get() * segment.get() }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <View
        style={styles.track}
        accessibilityRole="radiogroup"
        accessibilityLabel={accessibilityLabel}
        onLayout={(e) => segment.set((e.nativeEvent.layout.width - PAD * 2) / count)}>
        <Animated.View style={[styles.thumb, thumbStyle]} />
        {options.map((o, i) => {
          const on = i === index;
          return (
            <Pressable
              key={String(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => choose(i)}
              style={styles.item}>
              <Text style={[styles.text, on && styles.textOn]} numberOfLines={1}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((Colors) => ({
  track: { flexDirection: 'row', height: 40, borderRadius: 12, backgroundColor: Colors.field, padding: PAD },
  thumb: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: 10,
    backgroundColor: Colors.segmentOn,
    boxShadow: '0 1px 3px rgba(20,16,60,0.14)',
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 14, fontWeight: '500', color: Colors.inkSecondary },
  textOn: { color: Colors.ink, fontWeight: '700' },
}));
