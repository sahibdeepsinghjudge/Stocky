import { Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black, useFonts } from '@expo-google-fonts/nunito';
import { Stack, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { BootLoader } from '@/components/boot-loader';
import { Button } from '@/components/button';
import { DialogHost } from '@/components/dialog-host';
import { Mascot } from '@/components/mascot';
import { SafeAreaFix } from '@/components/safe-area-fix';
import '@/lib/install-app'; // web: catch the browser's install prompt as early as possible
import { checkInstallReferrer } from '@/lib/pending-invite';
import { setupPurchases } from '@/lib/purchases';
import { onboardingStep, SessionProvider, useSession } from '@/providers/session';
import { makeStyles, ThemeProvider, useTheme } from '@/providers/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black });

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaFix>
        <ThemeProvider>
          <KeyboardProvider>
            <SessionProvider>
              <ThemedStatusBar />
              <RootNavigator fontsLoaded={fontsLoaded} />
              <DialogHost />
            </SessionProvider>
          </KeyboardProvider>
        </ThemeProvider>
      </SafeAreaFix>
    </GestureHandlerRootView>
  );
}

function ThemedStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

function RootNavigator({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { session, loading, error, refresh, signOut } = useSession();
  const ready = fontsLoaded && !loading;
  // The native splash is hidden by <BootLoader /> once it has taken over the screen.

  // Purchases belong to the signed-in Supabase user (onboarding sells the unlock too).
  const userId = session?.user.id;
  useEffect(() => {
    if (userId) setupPurchases(userId).catch(() => {});
  }, [userId]);

  // Android: an invite link followed by a Play install brings its code along (once per install).
  useEffect(() => {
    checkInstallReferrer();
  }, []);

  let content = null;
  if (ready) content = session && error ? <AccountError message={error} onRetry={refresh} onSignOut={signOut} /> : <Routes />;

  return (
    <>
      {content}
      <BootLoader done={ready} fontsLoaded={fontsLoaded} />
    </>
  );
}

function Routes() {
  const { Colors } = useTheme();
  const { session, profile, household, role } = useSession();

  const signedIn = !!session;
  const onboarded = !!profile?.onboarded_at;
  // Where a blocked route (e.g. the app opening at "/") should land instead.
  const home: Href = !signedIn ? '/welcome' : !onboarded ? `/${onboardingStep(profile, household, role)}` : '/';

  return (
    // Moving between signed-out, onboarding and the app cross-fades rather than sliding.
    <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: Colors.ground } }}>
      {/* Invite links work in every state: they save the code and move on (see InviteLanding). */}
      <Stack.Screen name="i/[code]" />
      <Stack.Screen name="r/[code]" />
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
