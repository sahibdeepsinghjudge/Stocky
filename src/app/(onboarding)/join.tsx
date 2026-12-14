import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { Button } from '@/components/button';
import { MascotGuide } from '@/components/mascot-guide';
import { Screen } from '@/components/screen';
import { Radius } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { cleanInviteCode, formatInviteCode } from '@/lib/invite';
import { pendingInvite, useInvitePreview } from '@/lib/pending-invite';
import { friendlyError, supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

export default function JoinHomeScreen() {
  const { household, role } = useSession();
  // Already in a home (e.g. swiped back after creating or joining it): move forward instead of
  // showing a form that can only fail with "You already belong to a home".
  if (household) return <Redirect href={role === 'owner' ? '/invite' : '/ready'} />;
  return <JoinHomeForm />;
}

function JoinHomeForm() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { refresh } = useSession();
  // Came through a family invite link: the code is already filled in.
  const [code, setCode] = useState(() => (pendingInvite.get()?.kind === 'family' ? pendingInvite.get()!.code : ''));
  const preview = useInvitePreview(code.length === 6 ? { kind: 'family', code } : null);
  const previewName = preview?.kind === 'family' ? preview.homeName : null;
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const complete = code.length === 6;

  const join = async () => {
    if (!complete) return;
    setJoining(true);
    setError(null);
    const { error: rpcError } = await supabase.rpc('join_household', { p_code: code });
    if (rpcError) {
      setJoining(false);
      haptic.error();
      shake.set(withSequence(withTiming(-10, { duration: 50 }), withTiming(10, { duration: 50 }), withTiming(0, { duration: 60 })));
      setError(/no home/i.test(rpcError.message) ? "We couldn't find a home with that code. Check it with your family." : friendlyError(rpcError));
      return;
    }
    haptic.success();
    pendingInvite.clear();
    // People joining never see prices: whoever runs the home decides on a plan. Navigate before refreshing (see create).
    router.replace('/ready');
    await refresh();
  };

  return (
    <Screen back step={{ current: 2, total: 4 }} footer={<Button title="Join home" onPress={join} loading={joining} disabled={!complete} />}>
      <MascotGuide
        mood={previewName ? 'excited' : 'thinking'}
        fill={0.6}
        message={previewName ? `Found it! Tap Join and you'll share ${previewName}'s pantry and shopping list.` : 'Ask whoever set up Stocky. The code is in their Settings tab and looks like KX4-92P.'}
      />
      <Text style={Type.largeTitle}>{previewName ? `Join ${previewName}` : "Enter your family's code"}</Text>

      <Animated.View style={shakeStyle}>
        <TextInput
          value={formatInviteCode(code)}
          onChangeText={(text) => {
            const next = cleanInviteCode(text);
            if (next.length > code.length) haptic.select();
            setCode(next);
            if (error) setError(null);
          }}
          placeholder="ABC-123"
          placeholderTextColor={Colors.chevron}
          autoFocus={!code}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          maxLength={7}
          returnKeyType="join"
          onSubmitEditing={join}
          submitBehavior="submit"
          selectionColor={Colors.brand}
          accessibilityLabel="Invite code"
          style={[styles.code, !!error && { borderColor: Colors.low }]}
        />
      </Animated.View>
      {error ? (
        <Text style={[Type.footnote, { color: Colors.low, fontWeight: '500' }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  code: {
    height: 76,
    borderRadius: Radius.card,
    backgroundColor: Colors.card,
    borderWidth: 2,
    borderColor: 'transparent',
    textAlign: 'center',
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 6,
    color: Colors.ink,
    fontFamily: 'Menlo',
  },
}));
