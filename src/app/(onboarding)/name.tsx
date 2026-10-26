import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { MascotGuide } from '@/components/mascot-guide';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { haptic } from '@/lib/haptics';
import { onboardingIntent } from '@/lib/intent';
import { friendlyError, supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session';
import { useTheme } from '@/providers/theme';
import { MascotPicker } from '@/components/mascot-picker';
import { asVariant, type MascotVariant } from '@/components/mascot';

export default function NameScreen() {
  const { Type } = useTheme();
  const { session, profile, refresh, signOut } = useSession();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [mascot, setMascot] = useState<MascotVariant>(asVariant(profile?.mascot));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const trimmed = name.trim();

  const save = async () => {
    if (!trimmed || !session) return;
    setSaving(true);
    setError(null);
    const { error: updateError } = await supabase.from('profiles').update({ display_name: trimmed, mascot }).eq('id', session.user.id);
    if (updateError) {
      setSaving(false);
      haptic.error();
      setError(friendlyError(updateError));
      return;
    }
    await refresh();
    setSaving(false);
    router.push(onboardingIntent.get() === 'join' ? '/join' : '/start');
  };

  return (
    <Screen
      step={{ current: 1, total: 4 }}
      footer={
        <>
          <Button title="Continue" onPress={save} loading={saving} disabled={!trimmed} />
          <Button title="Use a different email" variant="plain" onPress={signOut} />
        </>
      }>
      <MascotGuide variant={mascot} mood="excited" fill={0.4} message="Hi, I'm Stocky! I'll keep an eye on your kitchen. What should I call you?" />
      <View style={{ gap: 8 }}>
        <Text style={Type.largeTitle}>What's your name?</Text>
        <Text style={Type.callout}>Your family will see this when you add things.</Text>
      </View>
      <TextField
        label="Your name"
        value={name}
        onChangeText={setName}
        error={error}
        placeholder="e.g. Aman"
        autoFocus
        autoCapitalize="words"
        textContentType="givenName"
        autoComplete="name-given"
        maxLength={40}
        returnKeyType="next"
        onSubmitEditing={save}
        submitBehavior="submit"
      />
      <MascotPicker value={mascot} onChange={setMascot} />
    </Screen>
  );
}
