import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { OtpInput } from '@/components/otp-input';
import { MascotGuide } from '@/components/mascot-guide';
import { Screen } from '@/components/screen';
import { demoPassword, isDemoEmail } from '@/lib/demo';
import { haptic } from '@/lib/haptics';
import { friendlyError, supabase } from '@/lib/supabase';
import { useTheme } from '@/providers/theme';

const RESEND_AFTER = 30;

export default function VerifyScreen() {
  const { Colors, Type } = useTheme();
  const { email } = useLocalSearchParams<{ email: string }>();
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [wait, setWait] = useState(RESEND_AFTER);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const verify = async (token: string) => {
    setVerifying(true);
    setError(null);
    const { error: verifyError } = isDemoEmail(email)
      ? await supabase.auth.signInWithPassword({ email, password: demoPassword(token) })
      : await supabase.auth.verifyOtp({ email, token, type: 'email' });
    if (verifyError) {
      setVerifying(false);
      haptic.error();
      setError(friendlyError(verifyError));
      setErrorKey((k) => k + 1);
      setCode('');
      return;
    }
    // Signed in: the root layout's guard moves us on to onboarding.
    haptic.success();
  };

  const resend = async () => {
    setNotice(null);
    setError(null);
    const { error: otpError } = isDemoEmail(email)
      ? { error: null }
      : await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (otpError) {
      haptic.error();
      setError(friendlyError(otpError));
      return;
    }
    haptic.success();
    setWait(RESEND_AFTER);
    setNotice('New code sent.');
  };

  return (
    <Screen
      back
      footer={
        <Button
          title={wait > 0 ? `Send a new code in 0:${String(wait).padStart(2, '0')}` : 'Send a new code'}
          variant="plain"
          disabled={wait > 0 || verifying}
          onPress={resend}
        />
      }>
      <MascotGuide mood="thinking" fill={0.3} message="It's on its way. Codes usually arrive in a few seconds." />
      <View style={{ gap: 8 }}>
        <Text style={Type.largeTitle}>Check your email</Text>
        <Text style={Type.callout}>
          Enter the code we sent to <Text style={{ fontWeight: '600', color: Colors.ink }}>{email}</Text>
        </Text>
      </View>

      <OtpInput value={code} onChange={setCode} onComplete={verify} errorKey={errorKey} disabled={verifying} />

      <View style={{ minHeight: 24, alignItems: 'center' }}>
        {verifying ? (
          <ActivityIndicator color={Colors.brand} />
        ) : error ? (
          <Text style={[Type.footnote, { color: Colors.low, fontWeight: '500', textAlign: 'center' }]} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : notice ? (
          <Text style={[Type.footnote, { color: Colors.plenty, fontWeight: '500' }]}>{notice}</Text>
        ) : null}
      </View>

      <Button title="Wrong email? Change it" variant="plain" onPress={() => router.back()} />

      {__DEV__ ? (
        <Text style={[Type.footnote, { textAlign: 'center' }]}>Local dev: codes arrive in Mailpit at http://127.0.0.1:54324</Text>
      ) : null}
    </Screen>
  );
}
