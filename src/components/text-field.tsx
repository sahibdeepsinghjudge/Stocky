import { forwardRef, useState, type ComponentRef } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

import { Radius } from '@/constants/theme';
import { makeStyles, useTheme } from '@/providers/theme';

type Props = TextInputProps & {
  label: string;
  error?: string | null;
  hint?: string;
};

export const TextField = forwardRef<ComponentRef<typeof TextInput>, Props>(function TextField({ label, error, hint, style, onFocus, onBlur, ...rest }, ref) {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text style={Type.label}>{label}</Text>
      <TextInput
        ref={ref}
        placeholderTextColor={Colors.inkTertiary}
        selectionColor={Colors.brand}
        accessibilityLabel={label}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, focused && styles.focused, !!error && styles.invalid, style]}
        {...rest}
      />
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={Type.footnote}>{hint}</Text>
      ) : null}
    </View>
  );
});

const useStyles = makeStyles((Colors, Type) => ({
  wrap: { gap: 8 },
  input: {
    height: 54,
    borderRadius: Radius.field,
    backgroundColor: Colors.card,
    paddingHorizontal: 16,
    fontSize: 17,
    fontWeight: '500',
    color: Colors.ink,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  focused: { borderColor: Colors.brand },
  invalid: { borderColor: Colors.low },
  error: { ...Type.footnote, color: Colors.low, fontWeight: '500' },
}));
