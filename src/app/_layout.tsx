import { Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black, useFonts } from '@expo-google-fonts/nunito';
import { Stack, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { Button } from '@/components/button';
import { Mascot } from '@/components/mascot';
import { SafeAreaFix } from '@/components/safe-area-fix';
import { setupPurchases } from '@/lib/purchases';
import { onboardingStep, SessionProvider, useSession } from '@/providers/session';
import { makeStyles, ThemeProvider, useTheme } from '@/providers/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black });

  return (
    <SafeAreaFix>
      <ThemeProvider>
        <KeyboardProvider>
          <SessionProvider>
            <ThemedStatusBar />
            <RootNavigator fontsLoaded={fontsLoaded} />
          </SessionProvider>
        </KeyboardProvider>
      </ThemeProvider>
    </SafeAreaFix>
  );
}

function ThemedStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

function RootNavigator({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { Colors } = useTheme();
  const { session, profile, household, role, loading, error, refresh, signOut } = useSession();
  const ready = fontsLoaded && !loading;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // Purchases belong to the signed-in Supabase user (onboarding sells the unlock too).
  const userId = session?.user.id;
  useEffect(() => {
    if (userId) setupPurchases(userId).catch(() => {});
  }, [userId]);

  if (!ready) return null;

  if (session && error) {
    return <AccountError message={error} onRetry={refresh} onSignOut={signOut} />;
  }

  const signedIn = !!session;
  const onboarded = !!profile?.onboarded_at;
  // Where a blocked route (e.g. the app opening at "/") should land instead.
  const home: Href = !signedIn ? '/welcome' : !onboarded ? `/${onboardingStep(profile, household, role)}` : '/';

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.ground } }}>
      <Stack.Protected guard={!signedIn} redirectTo={home}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !onboarded} redirectTo={home}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && onboarded} redirectTo={home}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
    </Stack>
  );
}

function AccountError({ message, onRetry, onSignOut }: { message: string; onRetry: () => void; onSignOut: () => void }) {
  const { Type } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.error}>
      <Mascot size={120} mood="sad" fill={0.2} />
      <Text style={[Type.title, { textAlign: 'center' }]}>We couldn't load your home</Text>
      <Text style={[Type.callout, { textAlign: 'center' }]}>{message}</Text>
      <Button title="Try again" onPress={onRetry} style={{ alignSelf: 'stretch' }} />
      <Button title="Sign out" variant="plain" onPress={onSignOut} />
    </View>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  error: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28, backgroundColor: Colors.ground },
}));
