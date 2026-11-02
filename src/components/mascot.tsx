import { useEffect } from 'react';
import { View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { Ease } from '@/constants/motion';
import { useTheme } from '@/providers/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Jar contents: a wavy surface at y = level (94 empty, 50 full) down to the rounded base. */
function contentsPath(level: number) {
  'worklet';
  return `M27 ${level} Q43 ${level - 7} 60 ${level} T93 ${level} V82 A20 20 0 0 1 73 102 H47 A20 20 0 0 1 27 82 Z`;
}


export type MascotMood = 'happy' | 'excited' | 'thinking' | 'sad';

/** Colour variants people pick for their own Stocky. "classic" is the brand logo. */
export const MASCOT_VARIANTS = {
  classic: { label: 'Classic', tile: '#5B4FE9', fill: '#FFD25E', lid: '#FFC93C', band: '#E8A91F' },
  mint: { label: 'Mint', tile: '#0F9F8F', fill: '#8EE6C4', lid: '#34D399', band: '#059669' },
  berry: { label: 'Berry', tile: '#D6336C', fill: '#F9A8D4', lid: '#F472B6', band: '#DB2777' },
  sunset: { label: 'Sunset', tile: '#EA580C', fill: '#FDBA74', lid: '#FB923C', band: '#C2410C' },
  ocean: { label: 'Ocean', tile: '#0284C7', fill: '#7DD3FC', lid: '#38BDF8', band: '#0369A1' },
  grape: { label: 'Grape', tile: '#7C3AED', fill: '#C4B5FD', lid: '#A78BFA', band: '#6D28D9' },
  lime: { label: 'Lime', tile: '#4D7C0F', fill: '#D9F99D', lid: '#A3E635', band: '#65A30D' },
  cocoa: { label: 'Cocoa', tile: '#7C4A1E', fill: '#E9B97A', lid: '#D4A373', band: '#9A6B3C' },
} as const;
export type MascotVariant = keyof typeof MASCOT_VARIANTS;
export const MASCOT_VARIANT_IDS = Object.keys(MASCOT_VARIANTS) as MascotVariant[];
export const asVariant = (v: string | null | undefined): MascotVariant => (v && v in MASCOT_VARIANTS ? (v as MascotVariant) : 'classic');

type Props = {
  /** Colour variant; defaults to the brand's classic indigo + honey. */
  variant?: MascotVariant;
  size?: number;
  mood?: MascotMood;
  /** How full the jar is, 0–1. The brand idea: the jar shows how stocked you are. */
  fill?: number;
  /** Indigo app-icon tile behind the jar. Off = jar only, for use on screens. */
  tile?: boolean;
  /** Blinks now and then (use on one hero mascot per screen at most). */
  animated?: boolean;
  /** First blink after this many ms (then every ~3 s). */
  blinkDelay?: number;
  /** Hide the ground shadow under the bare jar (e.g. when it sits inside a tile). */
  noShadow?: boolean;
  style?: ViewStyle;
};

const INK = '#1E1B4B';

function Mouth({ mood }: { mood: MascotMood }) {
  switch (mood) {
    case 'excited':
      return <Path d="M52 61 Q60 61 68 61 Q67 71 60 71 Q53 71 52 61 Z" fill={INK} />;
    case 'thinking':
      return <Path d="M54 65 Q60 63 66 65" stroke={INK} strokeWidth={3.4} fill="none" strokeLinecap="round" />;
    case 'sad':
      return <Path d="M53 67 Q60 61 67 67" stroke={INK} strokeWidth={3.4} fill="none" strokeLinecap="round" />;
    default:
      return <Path d="M53 63 Q60 70 67 63" stroke={INK} strokeWidth={3.6} fill="none" strokeLinecap="round" />;
  }
}

/** Stocky the jar. Same drawing as the brand logo, so it can be the app icon and a character. */
export function Mascot({ size = 120, mood = 'happy', fill = 0.45, tile = false, animated = false, blinkDelay = 3200, noShadow = false, variant = 'classic', style }: Props) {
  const { Colors, scheme } = useTheme();
  const v = MASCOT_VARIANTS[variant];
  // The classic tile follows the theme's brand colour (lighter indigo in dark mode).
  const tileColor = variant === 'classic' ? Colors.brand : v.tile;
  const reduceMotion = useReducedMotion();
  const blink = useSharedValue(1);

  useEffect(() => {
    if (!animated || reduceMotion) return;
    const cycle = withSequence(withDelay(3200, withTiming(0.1, { duration: 70 })), withTiming(1, { duration: 90 }));
    blink.set(withSequence(withDelay(blinkDelay, withTiming(0.1, { duration: 70 })), withTiming(1, { duration: 90 }), withRepeat(cycle, -1)));
  }, [animated, reduceMotion, blink, blinkDelay]);

  const eyeStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: blink.value }] }));

  // Contents surface between y=94 (empty) and y=50 (full). When the home restocks or runs
  // down, the jar visibly fills or drains instead of jumping: the brand idea, in motion.
  const level = 94 - Math.max(0, Math.min(1, fill)) * 44;
  const surface = useSharedValue(level);
  useEffect(() => {
    surface.set(withTiming(level, { duration: 700, easing: Ease.out }));
  }, [level, surface]);
  const contentsProps = useAnimatedProps(() => ({ d: contentsPath(surface.value) }));
  const eyesY = mood === 'thinking' ? 51 : 54;

  return (
    <View
      style={[{ width: size, height: size }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Stocky, a smiling jar">
      <View
        style={{
          width: size,
          height: size,
          borderRadius: tile ? size * 0.225 : 0,
          backgroundColor: tile ? tileColor : 'transparent',
          // Lift the tile off the page so it never melts into a light background.
          boxShadow: tile && size >= 40 ? `0 ${Math.round(size * 0.05)}px ${Math.round(size * 0.14)}px rgba(30,27,75,${scheme === 'dark' ? 0.5 : 0.2})` : undefined,
        }}>
        <View style={{ width: size, height: size, borderRadius: tile ? size * 0.225 : 0, overflow: 'hidden' }}>
        <Svg width={size} height={size} viewBox="0 0 120 120">
          {/* Soft ground shadow so the white jar stands out on white cards. */}
          {!tile && !noShadow ? <Ellipse cx={60} cy={107} rx={30} ry={4.5} fill={INK} opacity={scheme === 'dark' ? 0.45 : 0.14} /> : null}
          <Rect x={35} y={20} width={50} height={15} rx={6} fill={v.lid} />
          <Rect x={35} y={30} width={50} height={5} rx={2} fill={v.band} />
          <Rect x={39} y={34} width={42} height={7} rx={3} fill="#E4E1FF" />
          <Rect x={27} y={39} width={66} height={63} rx={20} fill="#FFFFFF" stroke={tile ? 'none' : '#CFCBF2'} strokeWidth={tile ? 0 : 2.5} />
          <AnimatedPath animatedProps={contentsProps} d={contentsPath(level)} fill={v.fill} />
          <Rect x={34} y={47} width={5} height={20} rx={2.5} fill="#E9E7FF" />
          <Circle cx={44} cy={63} r={3.6} fill="#FFB8C6" />
          <Circle cx={76} cy={63} r={3.6} fill="#FFB8C6" />
          <Mouth mood={mood} />
        </Svg>
        {/* Eyes sit in their own layer so they can blink. */}
        <Animated.View style={[{ position: 'absolute', inset: 0 }, eyeStyle, { transformOrigin: `50% ${(eyesY / 120) * 100}%` }]}>
          <Svg width={size} height={size} viewBox="0 0 120 120">
            <Circle cx={50} cy={eyesY} r={4.2} fill={INK} />
            <Circle cx={70} cy={eyesY} r={4.2} fill={INK} />
          </Svg>
        </Animated.View>
        </View>
      </View>
    </View>
  );
}
