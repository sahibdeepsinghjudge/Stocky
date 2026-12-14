import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { FamilyHero } from '@/components/family-hero';
import { Screen } from '@/components/screen';
import { Stepper } from '@/components/stepper';
import { TextField } from '@/components/text-field';
import { Radius } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { pendingInvite } from '@/lib/pending-invite';
import { friendlyError, supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

export default function CreateHomeScreen() {
  const { household, role } = useSession();
  // Already in a home (e.g. swiped back after creating or joining it): move forward instead of
  // showing a form that can only fail with "You already belong to a home".
  if (household) return <Redirect href={role === 'owner' ? '/invite' : '/ready'} />;
  return <CreateHomeForm />;
}

function CreateHomeForm() {
  const { Type } = useTheme();
  const styles = useStyles();
  const { profile, refresh } = useSession();
  const firstName = profile?.display_name?.split(' ')[0] ?? 'My';
  const [name, setName] = useState(`${firstName}'s Home`);
  const [people, setPeople] = useState(2);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const trimmed = name.trim();

  const create = async () => {
    if (!trimmed) return;
    setCreating(true);
    setError(null);
    const { error: rpcError } = await supabase.rpc('create_household', { p_name: trimmed, p_people: people });
    if (rpcError) {
      setCreating(false);
      haptic.error();
      setError(friendlyError(rpcError));
      return;
    }
    haptic.success();
    // Started from a friend's link: both homes get their extra items now. A failed claim
    // (expired, bad code) never blocks setting up the home.
    const invite = pendingInvite.get();
    let referredBy: string | null = null;
    if (invite?.kind === 'referral') {
      const { data } = await supabase.rpc('claim_referral', { p_code: invite.code });
      if (typeof data === 'string') referredBy = data;
    }
    pendingInvite.clear();
    // Navigate first: once the session knows about the home, this screen redirects away.
    router.replace(referredBy ? { pathname: '/plan', params: { referredBy } } : '/plan');
    await refresh();
  };

  return (
    <Screen back step={{ current: 2, total: 4 }} footer={<Button title="Create home" onPress={create} loading={creating} disabled={!trimmed} />}>
      <FamilyHero people={people} />
      <View style={{ gap: 6 }}>
        <Text style={Type.largeTitle}>Your home</Text>
        <Text style={Type.callout}>Everyone at home shares one pantry and one shopping list.</Text>
      </View>

      <TextField
        label="Home name"
        value={name}
        onChangeText={setName}
        error={error}
        autoCapitalize="words"
        maxLength={40}
        returnKeyType="done"
        selectTextOnFocus
      />

      <View style={styles.card}>
        <View style={{ gap: 4 }}>
          <Text style={Type.headline}>How many people live here?</Text>
          <Text style={Type.footnote}>Count everyone who eats at home, even those without a phone. Stocky uses this to guess how long things last.</Text>
        </View>
        <Stepper label="People at home" value={people} onChange={setPeople} unit={['person', 'people']} />
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, padding: 18, gap: 16 },
}));
