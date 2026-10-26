import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { haptic } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/providers/theme';

type Props = {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  unit: [singular: string, plural: string];
  label: string;
};

export function Stepper({ value, onChange, min = 1, max = 20, unit, label }: Props) {
  const { Type } = useTheme();
  const styles = useStyles();
  const step = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    if (next === value) {
      haptic.warning();
      return;
    }
    haptic.select();
    onChange(next);
  };

  return (
    <View style={styles.row} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ now: value, min, max, text: `${value} ${value === 1 ? unit[0] : unit[1]}` }} onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}>
      <RoundButton kind="minus" onPress={() => step(-1)} disabled={value <= min} />
      <View style={styles.value}>
        <Text style={styles.number}>{value}</Text>
        <Text style={Type.footnote}>{value === 1 ? unit[0] : unit[1]}</Text>
      </View>
      <RoundButton kind="plus" onPress={() => step(1)} disabled={value >= max} />
    </View>
  );
}

function RoundButton({ kind, onPress, disabled }: { kind: 'plus' | 'minus'; onPress: () => void; disabled: boolean }) {
  const { Colors } = useTheme();
  const styles = useStyles();
  const primary = kind === 'plus';
  return (
    <Pressable
      onPress={onPress}
      importantForAccessibility="no"
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: primary ? Colors.brand : Colors.brandTint, opacity: disabled ? 0.4 : 1 },
        pressed && { transform: [{ scale: 0.92 }] },
      ]}>
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={primary ? '#FFFFFF' : Colors.brandText} strokeWidth={2.8} strokeLinecap="round">
        <Path d={primary ? 'M12 5v14M5 12h14' : 'M5 12h14'} />
      </Svg>
    </Pressable>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { alignItems: 'center', minWidth: 90, height: 72, justifyContent: 'center', overflow: 'hidden' },
  number: { ...Type.largeTitle, fontSize: 48, lineHeight: 54 },
  round: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
}));
