import { ActivityIndicator, Pressable, Text, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Duration, Ease } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/providers/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = {
  title: string;
  onPress: () => void;
  /** whatsapp: the green "send on WhatsApp" button, for invites and lists. */
  variant?: 'primary' | 'secondary' | 'plain' | 'whatsapp';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
};

/** Dips slightly on touch-down, eases back on release, light haptic on press. */
export function Button({ title, onPress, variant = 'primary', loading, disabled, style }: Props) {
  const { Colors } = useTheme();
  const styles = useStyles();
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const inactive = disabled || loading;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPressIn={() => {
        scale.set(withTiming(0.97, { duration: Duration.press, easing: Ease.out }));
      }}
      onPressOut={() => {
        scale.set(withTiming(1, { duration: Duration.release, easing: Ease.out }));
      }}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[styles.base, styles[variant], inactive && variant === 'primary' && styles.primaryDisabled, pressStyle, style]}>
      {loading ? (
        <ActivityIndicator color={variant === 'primary' || variant === 'whatsapp' ? '#FFFFFF' : Colors.brand} />
      ) : (
        <Text style={[styles.text, variant !== 'primary' && variant !== 'whatsapp' && styles.textAlt, disabled && variant !== 'primary' && styles.textDisabled]}>
          {title}
        </Text>
      )}
    </AnimatedPressable>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  base: { height: 56, borderRadius: Radius.button, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primary: { backgroundColor: Colors.brand },
  primaryDisabled: { backgroundColor: Colors.brandDisabled },
  secondary: { backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border },
  plain: { backgroundColor: 'transparent', height: 44 },
  // A deep WhatsApp-like green that keeps white text readable (4.5:1+).
  whatsapp: { backgroundColor: '#15803D' },
  text: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  textAlt: { color: Colors.brandText },
  textDisabled: { color: Colors.inkTertiary },
}));
