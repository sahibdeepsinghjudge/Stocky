import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { haptic } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/providers/theme';

type Props = {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
  /** Text after the number, e.g. "people". */
  format?: (value: number) => string;
};

/** Compact − value + row for forms. */
export function MiniStepper({ value, onChange, min = 1, max = 20, label, format }: Props) {
  const styles = useStyles();
  const step = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    if (next === value) return haptic.warning();
    haptic.select();
    onChange(next);
  };
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format ? format(value) : String(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
      <Round minus onPress={() => step(-1)} disabled={value <= min} />
      <Text style={styles.value}>{format ? format(value) : value}</Text>
      <Round onPress={() => step(1)} disabled={value >= max} />
    </View>
  );
}

function Round({ minus, onPress, disabled }: { minus?: boolean; onPress: () => void; disabled: boolean }) {
  const { Colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      importantForAccessibility="no"
      style={({ pressed }) => [styles.round, { opacity: disabled ? 0.35 : pressed ? 0.6 : 1 }]}>
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={Colors.brandText} strokeWidth={3} strokeLinecap="round">
        <Path d={minus ? 'M5 12h14' : 'M12 5v14M5 12h14'} />
      </Svg>
    </Pressable>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 34, height: 34, borderRadius: 17, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 72, textAlign: 'center', fontSize: 16, fontWeight: '600', color: Colors.ink },
}));
