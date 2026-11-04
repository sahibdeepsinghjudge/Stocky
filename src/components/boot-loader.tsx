import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useColorScheme, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Mascot } from '@/components/mascot';
import { Ease } from '@/constants/motion';
import { useTheme } from '@/providers/theme';

/** Long enough for the jar to visibly fill once, short enough never to feel like waiting. */
const MIN_SHOW_MS = 1100;
/** Same size and spot as the native splash image (app.json → expo-splash-screen imageWidth). */
const JAR = 120;

type Props = {
  /** The app underneath is ready; play the exit once the jar has had its moment. */
  done: boolean;
  /** Fonts are in: the wordmark can show. */
  fontsLoaded: boolean;
};

/**
 * Stocky's opening: takes over from the native splash pixel-for-pixel (same jar, same place, same
 * background), then the jar fills up, gives a little hop, and the wordmark rises in underneath.
 * While the account is still loading the contents keep gently sloshing. When the app is ready the
 * whole thing lifts and fades away to reveal it. No bounce anywhere: everything eases.
 */
export function BootLoader({ done, fontsLoaded }: Props) {
  const { Colors, Type } = useTheme();
  // The native splash follows the phone's setting (not the in-app one), so match it for the handoff.
  const system = useColorScheme();
  const background = system === 'dark' ? '#000000' : '#FFFFFF';
  const reduceMotion = useReducedMotion();

  const [fill, setFill] = useState(0.45);
  const [gone, setGone] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const started = useRef(false);

  const hop = useSharedValue(0);
  const words = useSharedValue(0);
  const exit = useSharedValue(0);

  // Hand over from the native splash only once this view is on screen, so there's no blank frame.
  const onLayout = () => {
    if (started.current) return;
    started.current = true;
    SplashScreen.hideAsync().catch(() => {});
  };

  useEffect(() => {
    // Fill the jar, then keep it sloshing between half and nearly full while we wait.
    const timers = [
      setTimeout(() => setFill(0.92), 120),
      setTimeout(() => setMinElapsed(true), MIN_SHOW_MS),
    ];
    // Still loading after the first fill (slow network): the contents slosh gently while we wait.
    let level = 0.92;
    let slosh: ReturnType<typeof setInterval> | undefined;
    timers.push(
      setTimeout(() => {
        slosh = setInterval(() => {
          level = level > 0.8 ? 0.62 : 0.92;
          setFill(level);
        }, 900);
      }, MIN_SHOW_MS + 400),
    );
    if (!reduceMotion) {
      hop.set(withDelay(260, withRepeat(withSequence(withTiming(1, { duration: 260, easing: Ease.out }), withTiming(0, { duration: 420, easing: Ease.inOut }), withTiming(0, { duration: 500 })), -1)));
    }
    return () => {
      timers.forEach(clearTimeout);
      if (slosh) clearInterval(slosh);
    };
  }, [hop, reduceMotion]);

  useEffect(() => {
    if (fontsLoaded) words.set(withDelay(180, withTiming(1, { duration: 420, easing: Ease.out })));
  }, [fontsLoaded, words]);

  const leaving = done && minElapsed;
  useEffect(() => {
    if (!leaving) return;
    exit.set(
      withTiming(1, { duration: 380, easing: Ease.in }, (finished) => {
        if (finished) scheduleOnRN(setGone, true);
      }),
    );
  }, [leaving, exit]);

  const rootStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.get() }));
  const jarStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -hop.get() * 12 - exit.get() * 24 }, { scale: 1 + exit.get() * 0.12 }],
  }));
  const shadowStyle = useAnimatedStyle(() => ({ opacity: 1 - hop.get() * 0.45, transform: [{ scaleX: 1 - hop.get() * 0.18 }] }));
  const wordsStyle = useAnimatedStyle(() => ({
    opacity: words.get() * (1 - exit.get()),
    transform: [{ translateY: interpolate(words.get(), [0, 1], [12, 0]) }],
  }));

  if (gone) return null;

  return (
    <Animated.View onLayout={onLayout} pointerEvents={leaving ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, styles.root, { backgroundColor: background }, rootStyle]}>
      <View style={styles.center}>
        {/* The jar's ground shadow, drawn apart from the jar so it can shrink while the jar hops. */}
        <Animated.View style={[styles.shadow, { opacity: system === 'dark' ? 0.45 : 0.14 }]}>
          <Animated.View style={[styles.shadowShape, shadowStyle]} />
        </Animated.View>
        <Animated.View style={jarStyle}>
          <Mascot size={JAR} fill={fill} mood={leaving ? 'excited' : 'happy'} animated noShadow blinkDelay={700} />
        </Animated.View>
      </View>
      <Animated.View style={[styles.words, wordsStyle]}>
        <Text style={[Type.wordmark, styles.wordmark, { color: system === 'dark' ? '#8F86FF' : Colors.brand }]}>stocky</Text>
        <Text style={[styles.tagline, { color: system === 'dark' ? '#AEAEB2' : '#6B6B72' }]}>Know what's at home</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { zIndex: 1000, alignItems: 'center', justifyContent: 'center' },
  center: { width: JAR, height: JAR, alignItems: 'center', justifyContent: 'center' },
  // Matches the ellipse in the mascot drawing: centre (60, 107), radii 30 × 4.5 on a 120 grid.
  shadow: { position: 'absolute', top: (102.5 / 120) * JAR, left: (30 / 120) * JAR, width: (60 / 120) * JAR, height: (9 / 120) * JAR },
  shadowShape: { flex: 1, borderRadius: JAR, backgroundColor: '#1E1B4B' },
  words: { position: 'absolute', top: '50%', marginTop: JAR / 2 + 18, alignItems: 'center', gap: 2 },
  wordmark: { fontSize: 40, lineHeight: 46 },
  tagline: { fontSize: 15, fontWeight: '600' },
});
