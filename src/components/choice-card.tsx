import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Radius } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/providers/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = {
  title: string;
  subtitle: string;
  icon: ReactNode;
  onPress: () => void;
};

export function ChoiceCard({ title, subtitle, icon, onPress }: Props) {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      onPressIn={() => scale.set(withTiming(0.97, { duration: 90, easing: Easing.out(Easing.quad) }))}
      onPressOut={() => scale.set(withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) }))}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[styles.card, style]}>
      <View style={styles.icon}>{icon}</View>
      <View style={styles.text}>
        <Text style={Type.headline}>{title}</Text>
        <Text style={Type.footnote}>{subtitle}</Text>
      </View>
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={Colors.chevron} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M9 5l7 7-7 7" />
      </Svg>
    </AnimatedPressable>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: Radius.card,
    backgroundColor: Colors.card,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: Colors.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
}));
