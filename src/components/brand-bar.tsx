import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Mascot } from '@/components/mascot';
import { Ease, Motion } from '@/constants/motion';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { useHomeLevel } from '@/lib/home-level';
import { makeStyles, useTheme } from '@/providers/theme';

type Props = {
  /** Back button on the left; pass a label ("Pantry") to name where it goes. */
  back?: boolean | string;
  /** e.g. "Step 2 of 3" progress shown on the right. */
  step?: { current: number; total: number };
};

export function Wordmark({ size = 22 }: { size?: number }) {
  const { Type } = useTheme();
  return <Text style={[Type.wordmark, { fontSize: size, lineHeight: size * 1.15 }]}>stocky</Text>;
}

/** Stocky branding at the top of every screen: back (if any), then logo + wordmark on the left, progress on the right. */
export function BrandBar({ back, step }: Props) {
  const { Colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.bar}>
      {back && router.canGoBack() ? (
        <Pressable
          onPress={() => {
            haptic.tap();
            router.back();
          }}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={typeof back === 'string' ? `Back to ${back}` : 'Back'}
          style={({ pressed }) => [styles.back, typeof back === 'string' && styles.backLabelled, pressed && { opacity: 0.6 }]}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={typeof back === 'string' ? Colors.brandText : Colors.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M15 5l-7 7 7 7" />
          </Svg>
          {typeof back === 'string' ? (
            <Text style={styles.backText} numberOfLines={1}>
              {back}
            </Text>
          ) : null}
        </Pressable>
      ) : null}

      <BrandJar />

      {step ? (
        <View style={styles.dots} accessibilityLabel={`Step ${step.current} of ${step.total}`}>
          {Array.from({ length: step.total }, (_, i) => (
            <View key={i} style={[styles.dot, i < step.current && styles.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function linesFor(level: ReturnType<typeof useHomeLevel>): string[] {
  if (!level) return ["Hi, I'm Stocky!", 'I keep track of what is at home.', 'No more double-buying.'];
  if (level.lowCount > 2) return [`${level.lowCount} things are running low.`, 'Check your list before you shop!'];
  if (level.lowCount > 0) return [`${level.lowCount === 1 ? 'One thing is' : 'Two things are'} running low.`, 'Almost all stocked!'];
  return ['All stocked up!', 'Your pantry looks great.', 'Nothing to buy right now.'];
}

/**
 * The jar in the bar is alive: its fill shows how stocked the home is, it blinks,
 * and a tap makes it wiggle and say something about your pantry.
 */
function BrandJar() {
  const styles = useStyles();
  const level = useHomeLevel();
  const tilt = useSharedValue(0);
  const [line, setLine] = useState<string | null>(null);
  const turn = useRef(0);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(hide.current ?? undefined), []);
  const tiltStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value}deg` }] }));

  const poke = () => {
    feedback.chirp();
    // A curious head-tilt and back, eased both ways (no wobble).
    tilt.set(withSequence(withTiming(-12, { duration: 140, easing: Ease.out }), withTiming(-12, { duration: 160 }), withTiming(0, { duration: 260, easing: Ease.inOut })));
    const lines = linesFor(level);
    setLine(lines[turn.current++ % lines.length]);
    clearTimeout(hide.current ?? undefined);
    hide.current = setTimeout(() => setLine(null), 2200);
  };

  const fill = level?.fill ?? 0.55;
  return (
    <View style={styles.brand}>
      <Pressable onPress={poke} hitSlop={10} accessibilityRole="button" accessibilityLabel="Stocky" accessibilityHint="Says how stocked your home is" style={styles.brandRow}>
        <Animated.View style={tiltStyle}>
          <Mascot size={28} fill={fill} mood={level && level.lowCount > 2 ? 'thinking' : 'happy'} tile animated />
        </Animated.View>
        <Wordmark size={20} />
      </Pressable>
      {line ? (
        <Animated.View entering={Motion.rise} exiting={Motion.exit} style={styles.bubble} pointerEvents="none" accessibilityLiveRegion="polite">
          <View style={styles.bubbleTail} />
          <Text style={styles.bubbleText}>{line}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  bar: { height: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, zIndex: 10 },
  brand: { flex: 1, alignItems: 'flex-start', zIndex: 10 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  bubble: {
    position: 'absolute',
    top: 40,
    backgroundColor: Colors.ink,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: 240,
  },
  bubbleTail: { position: 'absolute', top: -5, left: 9, width: 12, height: 12, backgroundColor: Colors.ink, transform: [{ rotate: '45deg' }] },
  bubbleText: { color: Colors.ground, fontSize: 14, fontWeight: '600' },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backLabelled: { width: undefined, flexDirection: 'row', gap: 2, paddingLeft: 8, paddingRight: 14 },
  backText: { fontSize: 16, fontWeight: '600', color: Colors.brandText },
  dots: { flexDirection: 'row', gap: 5 },
  dot: { width: 14, height: 6, borderRadius: 3, backgroundColor: Colors.dotOff },
  dotOn: { backgroundColor: Colors.brand },
}));
