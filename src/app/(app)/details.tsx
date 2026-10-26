import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { MiniStepper } from '@/components/mini-stepper';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { Radius } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { friendlyError, supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';
import { MascotPicker } from '@/components/mascot-picker';
import { asVariant, type MascotVariant } from '@/components/mascot';

/** Edit your name and the home's name / size. */
export default function EditDetailsSheet() {
  const { Type, Colors } = useTheme();
  const styles = useStyles();
  const { session, profile, household, refresh } = useSession();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [mascot, setMascot] = useState<MascotVariant>(asVariant(profile?.mascot));
  const [homeName, setHomeName] = useState(household?.name ?? '');
  const [people, setPeople] = useState(household?.people_count ?? 2);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!session || !household) return null;

  const changed = name.trim() !== (profile?.display_name ?? '') || mascot !== asVariant(profile?.mascot) || homeName.trim() !== household.name || people !== household.people_count;
  const valid = !!name.trim() && !!homeName.trim();

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      if (name.trim() !== profile?.display_name || mascot !== asVariant(profile?.mascot)) {
        const { error: e } = await supabase.from('profiles').update({ display_name: name.trim(), mascot }).eq('id', session.user.id);
        if (e) throw e;
      }
      if (homeName.trim() !== household.name || people !== household.people_count) {
        const { error: e } = await supabase.from('households').update({ name: homeName.trim(), people_count: people }).eq('id', household.id);
        if (e) throw e;
      }
      haptic.success();
      await refresh();
      router.back();
    } catch (e) {
      haptic.error();
      setError(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <View style={styles.header}>
      <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" style={{ width: 70 }}>
        <Text style={styles.cancel}>Cancel</Text>
      </Pressable>
      <Text style={[Type.headline, { flex: 1, textAlign: 'center' }]}>Edit details</Text>
      <View style={{ width: 70 }} />
    </View>
  );

  return (
    <Screen sheet header={header} footer={<Button title="Save" onPress={save} loading={saving} disabled={!changed || !valid} />}>
      <TextField label="Your name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={40} textContentType="givenName" />
      <MascotPicker value={mascot} onChange={setMascot} />
      <TextField label="Home name" value={homeName} onChangeText={setHomeName} autoCapitalize="words" maxLength={40} />
      <View style={styles.card}>
        <View style={{ flex: 1 }}>
          <Text style={Type.headline}>People at home</Text>
          <Text style={Type.footnote}>Used for new items' estimates.</Text>
        </View>
        <MiniStepper label="People at home" value={people} onChange={setPeople} format={(n) => `${n} ${n === 1 ? 'person' : 'people'}`} />
      </View>
      {error ? <Text style={[Type.footnote, { color: Colors.low }]}>{error}</Text> : null}
    </Screen>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8 },
  cancel: { fontSize: 17, color: Colors.brandText },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.card, padding: 16 },
}));
