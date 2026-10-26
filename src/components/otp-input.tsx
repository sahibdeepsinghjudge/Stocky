import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/providers/theme';

type Props = {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  onComplete: (value: string) => void;
  /** Bump this number to shake the boxes (wrong code). */
  errorKey?: number;
  disabled?: boolean;
};

/**
 * One real TextInput behind visual boxes, so paste and the system's
 * "code from Mail/Messages" suggestion both work.
 */
export function OtpInput({ length = 6, value, onChange, onComplete, errorKey = 0, disabled }: Props) {
  const styles = useStyles();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(true);
  const shake = useSharedValue(0);

  useEffect(() => {
    if (errorKey === 0) return;
    shake.set(withSequence(
      withTiming(-10, { duration: 50 }),
      withTiming(10, { duration: 50 }),
      withTiming(-8, { duration: 50 }),
      withTiming(8, { duration: 50 }),
      withTiming(0, { duration: 60 }),
    ));
    inputRef.current?.focus();
  }, [errorKey, shake]);

  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  return (
    <Pressable onPress={() => inputRef.current?.focus()} accessible={false}>
      <Animated.View style={[styles.row, shakeStyle]}>
        {Array.from({ length }, (_, i) => {
          const char = value[i] ?? '';
          const active = focused && !disabled && (i === value.length || (i === length - 1 && value.length === length));
          return <Box key={i} char={char} active={active} />;
        })}
      </Animated.View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(text) => {
          const digits = text.replace(/\D/g, '').slice(0, length);
          if (digits.length > value.length) haptic.select();
          onChange(digits);
          if (digits.length === length) onComplete(digits);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        editable={!disabled}
        autoFocus
        maxLength={length}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        accessibilityLabel={`${length}-digit code`}
        caretHidden
        style={styles.hiddenInput}
      />
    </Pressable>
  );
}

function Box({ char, active }: { char: string; active: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.box, active && styles.boxActive, !!char && styles.boxFilled]}>
      <Text style={styles.char}>{char}</Text>
    </View>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  box: {
    flex: 1,
    height: 60,
    borderRadius: Radius.field,
    backgroundColor: Colors.card,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxActive: { borderColor: Colors.brand },
  boxFilled: { backgroundColor: Colors.card },
  char: { fontSize: 26, fontWeight: '700', color: Colors.ink },
  // Nearly invisible but still focusable and autofill-able.
  hiddenInput: { position: 'absolute', inset: 0, opacity: 0.02, color: 'transparent' },
}));
