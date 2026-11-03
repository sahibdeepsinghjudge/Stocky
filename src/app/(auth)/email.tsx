import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { Button } from '@/components/button';
import { MascotGuide } from '@/components/mascot-guide';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { isDemoEmail } from '@/lib/demo';
import { haptic } from '@/lib/haptics';
import { friendlyError, supabase } from '@/lib/supabase';
import { useTheme } from '@/providers/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function EmailScreen() {
  const { Type } = useTheme();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const trimmed = email.trim().toLowerCase();

  const send = async () => {
    if (!EMAIL.test(trimmed)) {
      haptic.error();
      setError("That doesn't look like an email address.");
      return;
    }
    if (isDemoEmail(trimmed)) {
      router.push({ pathname: '/verify', params: { email: trimmed } });
      return;
    }
    setSending(true);
    setError(null);
    const { error: otpError } = await supabase.auth.signInWithOtp({ email: trimmed, options: { shouldCreateUser: true } });
    setSending(false);
    if (otpError) {
      haptic.error();
      setError(friendlyError(otpError));
      return;
    }
    haptic.success();
    router.push({ pathname: '/verify', params: { email: trimmed } });
  };

  return (
    <Screen back footer={<Button title="Send code" onPress={send} loading={sending} disabled={!trimmed} />}>
      <MascotGuide mood="happy" fill={0.2} message="I'll email you a 6-digit code. No password to remember!" />
      <Text style={Type.largeTitle}>What's your email?</Text>
      <TextField
        label="Email"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          if (error) setError(null);
        }}
        error={error}
        placeholder="you@example.com"
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        returnKeyType="send"
        onSubmitEditing={send}
        submitBehavior="submit"
      />
    </Screen>
  );
}
