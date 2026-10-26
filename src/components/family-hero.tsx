import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
  ZoomOut,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';

import { Mascot, type MascotMood } from '@/components/mascot';
import { makeStyles, useTheme } from '@/providers/theme';

const AnimatedLine = Animated.createAnimatedComponent(Line);

const W = 320;
const H = 250;
const C = { x: W / 2, y: H / 2 }; // the home's Stocky, in the big bubble
const ORBIT = { rx: 122, ry: 92 }; // family bubbles circle on this ellipse
const HUB = 116;
const BUBBLE = 54;
const MAX = 6;
const TINTS = ['#FFE3EC', '#DFF3E4', '#FFF1CC', '#DCEBFF', '#EEE2FF', '#FFE6D5'];
const DARK_TINTS = ['#4A2433', '#1E3A26', '#40350F', '#1C2C48', '#33244D', '#47301F'];
const MOODS: MascotMood[] = ['happy', 'excited', 'happy', 'excited', 'happy', 'excited'];
const FILLS = [0.7, 0.45, 0.85, 0.6, 0.35, 0.75];

/** Where bubble i sits right now: evenly spaced on the orbit, turned by `spin`. */
function spot(i: number, count: number, spin: number) {
  'worklet';
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, count) + spin;
  return { x: C.x + ORBIT.rx * Math.cos(angle), y: C.y + ORBIT.ry * Math.sin(angle) };
}

/**
 * The home being created: your Stocky floating in a big bubble, with one little Stocky per
 * person drifting around it, all linked. Bubbles join and leave as the people count changes.
 */
export function FamilyHero({ people }: { people: number }) {
  const { Colors, scheme } = useTheme();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const shown = Math.min(people, MAX);
  const extra = people - shown;

  const spin = useSharedValue(0);
  const count = useSharedValue(shown);
  const float = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    // One slow lap every 40 s: alive, never busy.
    spin.set(withRepeat(withTiming(2 * Math.PI, { duration: 40_000, easing: Easing.linear }), -1));
    float.set(withRepeat(withSequence(withTiming(-5, { duration: 1800, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.sin) })), -1));
  }, [reduceMotion, spin, float]);

  useEffect(() => {
    // Re-space smoothly when someone joins or leaves.
    count.set(withTiming(shown, { duration: 450, easing: Easing.out(Easing.cubic) }));
  }, [shown, count]);

  const hubStyle = useAnimatedStyle(() => ({ transform: [{ translateY: float.value }] }));

  return (
    <View style={styles.wrap} accessible accessibilityRole="image" accessibilityLabel={`Your home with ${people} ${people === 1 ? 'person' : 'people'}`}>
      <View style={{ width: W, height: H }}>
        <Svg width={W} height={H} style={{ position: 'absolute' }}>
          {Array.from({ length: shown }, (_, i) => (
            <Link key={i} index={i} count={count} spin={spin} float={float} color={Colors.brand} />
          ))}
        </Svg>

        {Array.from({ length: shown }, (_, i) => (
          <Bubble
            key={i}
            index={i}
            count={count}
            spin={spin}
            tint={(scheme === 'dark' ? DARK_TINTS : TINTS)[i]}
            label={i === shown - 1 && extra > 0 ? `+${extra + 1}` : null}
          />
        ))}

        <Animated.View style={[styles.hub, { left: C.x - HUB / 2, top: C.y - HUB / 2 }, hubStyle]}>
          <Mascot size={84} mood="happy" fill={0.6} animated blinkDelay={900} noShadow />
        </Animated.View>
      </View>
    </View>
  );
}

/** A soft dashed line from the centre to a bubble, following it as it drifts. */
function Link({ index, count, spin, float, color }: { index: number; count: SharedValue<number>; spin: SharedValue<number>; float: SharedValue<number>; color: string }) {
  const props = useAnimatedProps(() => {
    const p = spot(index, count.value, spin.value);
    return { x1: C.x, y1: C.y + float.value, x2: p.x, y2: p.y };
  });
  return <AnimatedLine stroke={color} strokeOpacity={0.35} strokeWidth={2.5} strokeDasharray={[5, 7]} strokeLinecap="round" animatedProps={props} />;
}

/** One family member: a little Stocky in a coloured bubble, drifting on the orbit. */
function Bubble({ index, count, spin, tint, label }: { index: number; count: SharedValue<number>; spin: SharedValue<number>; tint: string; label: string | null }) {
  const styles = useStyles();
  const position = useAnimatedStyle(() => {
    const p = spot(index, count.value, spin.value);
    // A small wobble of their own so they don't move in lockstep.
    const wobble = Math.sin(spin.value * 6 + index * 1.7) * 3;
    return { transform: [{ translateX: p.x - BUBBLE / 2 }, { translateY: p.y - BUBBLE / 2 + wobble }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, position]}>
      <Animated.View entering={ZoomIn.duration(280).easing(Easing.out(Easing.cubic))} exiting={ZoomOut.duration(180)} style={[styles.bubble, { backgroundColor: tint }]}>
        {label ? <Text style={styles.more}>{label}</Text> : <Mascot size={40} mood={MOODS[index]} fill={FILLS[index]} noShadow />}
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = makeStyles((Colors) => ({
  wrap: { alignItems: 'center' },
  hub: {
    position: 'absolute',
    width: HUB,
    height: HUB,
    borderRadius: HUB / 2,
    backgroundColor: Colors.brandTint,
    borderWidth: 3,
    borderColor: Colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 10px 28px rgba(91,79,233,0.28)',
  },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: BUBBLE / 2, alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(30,27,75,0.14)' },
  more: { fontSize: 18, fontWeight: '800', color: Colors.brandText },
}));
