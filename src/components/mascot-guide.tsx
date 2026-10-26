import { Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Mascot, type MascotMood, type MascotVariant } from '@/components/mascot';
import { Radius } from '@/constants/theme';
import { makeStyles } from '@/providers/theme';

type Props = {
  message: string;
  mood?: MascotMood;
  /** How full the jar looks: onboarding fills it step by step. */
  fill?: number;
  /** Big jar with the bubble above it (celebration screens). */
  stacked?: boolean;
  variant?: MascotVariant;
};

/** Stocky talking to you: the jar with a speech bubble. Used to guide onboarding. */
export function MascotGuide({ message, mood = 'happy', fill = 0.5, stacked, variant }: Props) {
  const styles = useStyles();
  if (stacked) {
    return (
      <View style={styles.stacked}>
        <Animated.View entering={FadeIn.delay(150).duration(250)} style={styles.bubble}>
          <Text style={styles.text}>{message}</Text>
          <View style={[styles.tail, styles.tailDown]} />
        </Animated.View>
        <Mascot size={140} mood={mood} fill={fill} variant={variant} tile animated />
      </View>
    );
  }
  return (
    <View style={styles.row} accessible accessibilityLabel={`Stocky says: ${message}`}>
      <Mascot size={64} mood={mood} fill={fill} variant={variant} animated />
      <Animated.View entering={FadeIn.delay(150).duration(250)} style={[styles.bubble, styles.bubbleSide]}>
        <View style={[styles.tail, styles.tailLeft]} />
        <Text style={styles.text}>{message}</Text>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stacked: { alignItems: 'center', gap: 14 },
  bubble: { backgroundColor: Colors.card, borderRadius: Radius.card, paddingHorizontal: 16, paddingVertical: 12, maxWidth: 300 },
  bubbleSide: { flex: 1 },
  text: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: Colors.ink },
  tail: { position: 'absolute', width: 14, height: 14, backgroundColor: Colors.card, transform: [{ rotate: '45deg' }] },
  tailLeft: { left: -6, top: '50%', marginTop: -7 },
  tailDown: { bottom: -6, left: '50%', marginLeft: -7 },
}));
