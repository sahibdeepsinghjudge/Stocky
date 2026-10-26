import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Mascot } from '@/components/mascot';
import { feedback } from '@/lib/feedback';
import { makeStyles, useTheme } from '@/providers/theme';

const CONFETTI_COLORS = ['#5B4FE9', '#FFC93C', '#FF7AA2', '#34C759', '#5AC8FA', '#FF9F0A'];
const NOTES = ['♪', '♫', '♪', '♬'];

type Props = { title: string; message: string; onDone: () => void };

/** Stocky does a happy dance under falling confetti. Shown right after a plan is bought. */
export function Celebration({ title, message, onDone }: Props) {
  const { Type } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    feedback.yay();
  }, []);

  return (
    <View style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom, 20) }]}>
      {reduceMotion ? null : <Confetti />}
      <View style={styles.stage}>
        {reduceMotion ? null : NOTES.map((n, i) => <Note key={i} index={i} glyph={n} />)}
        <DancingStocky still={reduceMotion} />
      </View>
      <Animated.View entering={FadeIn.delay(400).duration(400)} style={styles.copy}>
        <Text style={[Type.largeTitle, { textAlign: 'center' }]}>{title}</Text>
        <Text style={[Type.body, styles.message]}>{message}</Text>
      </Animated.View>
      <Button title="Let's go!" onPress={onDone} style={styles.button} />
    </View>
  );
}

/** Hop, sway and squash on a beat (~120 bpm). */
function DancingStocky({ still }: { still: boolean }) {
  const hop = useSharedValue(0);
  const sway = useSharedValue(0);
  const squash = useSharedValue(1);

  useEffect(() => {
    if (still) return;
    const beat = 250;
    hop.set(withRepeat(withSequence(withTiming(-26, { duration: beat, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: beat, easing: Easing.in(Easing.quad) })), -1));
    sway.set(withRepeat(withSequence(withTiming(-12, { duration: beat * 2, easing: Easing.inOut(Easing.sin) }), withTiming(12, { duration: beat * 2, easing: Easing.inOut(Easing.sin) })), -1, true));
    squash.set(withRepeat(withSequence(withDelay(beat * 2 - 80, withTiming(0.9, { duration: 80 })), withTiming(1, { duration: 120 })), -1));
  }, [still, hop, sway, squash]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: hop.value }, { rotate: `${sway.value}deg` }, { scaleY: squash.value }, { scaleX: 2 - squash.value }],
  }));
  const shadow = useAnimatedStyle(() => ({ transform: [{ scale: 1 + hop.value / 80 }], opacity: 0.18 + hop.value / 300 }));

  return (
    <View style={{ alignItems: 'center' }}>
      <Animated.View style={style}>
        <Mascot size={170} mood="excited" fill={0.95} tile animated blinkDelay={600} />
      </Animated.View>
      <Animated.View style={[{ width: 120, height: 14, borderRadius: 7, backgroundColor: '#1E1B4B', marginTop: 12 }, shadow]} />
    </View>
  );
}

/** Music notes drifting up around the dancer. */
function Note({ index, glyph }: { index: number; glyph: string }) {
  const { Colors } = useTheme();
  const rise = useSharedValue(0);
  useEffect(() => {
    rise.set(withDelay(index * 450, withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1)));
  }, [index, rise]);
  const left = index % 2 ? 210 : 10;
  const style = useAnimatedStyle(() => ({
    opacity: rise.value < 0.15 ? rise.value / 0.15 : 1 - rise.value,
    transform: [{ translateY: -90 * rise.value }, { translateX: (index % 2 ? 1 : -1) * 18 * rise.value }, { rotate: `${(index % 2 ? 15 : -15) * rise.value}deg` }],
  }));
  return <Animated.Text style={[{ position: 'absolute', left, top: 70, fontSize: 30, color: Colors.brand, fontWeight: '800' }, style]}>{glyph}</Animated.Text>;
}

/** A few dozen confetti pieces falling and tumbling, each with its own lane and speed. */
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: `${(i * 37) % 100}%`,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        delay: (i * 97) % 1400,
        duration: 2600 + ((i * 53) % 1600),
        size: 7 + (i % 3) * 3,
        round: i % 4 === 0,
      })),
    [],
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pieces.map((p, i) => (
        <Piece key={i} {...p} />
      ))}
    </View>
  );
}

function Piece({ left, color, delay, duration, size, round }: { left: string; color: string; delay: number; duration: number; size: number; round: boolean }) {
  const fall = useSharedValue(0);
  useEffect(() => {
    fall.set(withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1)));
  }, [delay, duration, fall]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: -40 + fall.value * 900 }, { translateX: Math.sin(fall.value * 12) * 14 }, { rotate: `${fall.value * 720}deg` }],
  }));
  return (
    <Animated.View
      style={[
        { position: 'absolute', top: 0, left: left as `${number}%`, width: size, height: round ? size : size * 1.6, borderRadius: round ? size / 2 : 2, backgroundColor: color },
        style,
      ]}
    />
  );
}

const useStyles = makeStyles((Colors) => ({
  root: { flex: 1, backgroundColor: Colors.ground, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, overflow: 'hidden' },
  stage: { width: 250, height: 260, alignItems: 'center', justifyContent: 'flex-end', marginTop: 20 },
  copy: { alignItems: 'center', gap: 10 },
  message: { color: Colors.inkSecondary, textAlign: 'center', maxWidth: 320 },
  button: { alignSelf: 'stretch' },
}));
