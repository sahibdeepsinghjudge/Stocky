import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { MascotGuide } from '@/components/mascot-guide';
import { Screen } from '@/components/screen';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { friendlyError, supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

export default function ReadyScreen() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { session, profile, household, role, refresh } = useSession();
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstName = profile?.display_name?.split(' ')[0] ?? '';

  const finish = async () => {
    if (!session) return;
    setFinishing(true);
    setError(null);
    const { error: updateError } = await supabase.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', session.user.id);
    if (updateError) {
      setFinishing(false);
      haptic.error();
      setError(friendlyError(updateError));
      return;
    }
    feedback.yay();
    // The root guard now sends us into the app.
    await refresh();
  };

  return (
    <Screen fill footer={<Button title="Start stocking" onPress={finish} loading={finishing} />}>
      <View style={styles.center}>
        <MascotGuide stacked mood="excited" fill={0.95} message="Yay! Let's fill your pantry." />
        <View style={{ gap: 10, alignItems: 'center' }}>
          <Text style={[Type.largeTitle, { textAlign: 'center' }]}>You're all set{firstName ? `, ${firstName}` : ''}!</Text>
          <Text style={[Type.body, { color: Colors.inkSecondary, textAlign: 'center' }]}>
            {role === 'member' ? `You've joined ${household?.name}.` : `${household?.name} is ready.`} Add what's in your kitchen and Stocky will tell you before
            things run out.
          </Text>
          {error ? <Text style={[Type.footnote, { color: Colors.low }]}>{error}</Text> : null}
        </View>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24 },
}));
