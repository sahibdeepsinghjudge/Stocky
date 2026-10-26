import { router } from 'expo-router';
import { Share, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { MascotGuide } from '@/components/mascot-guide';
import { Screen } from '@/components/screen';
import { Radius } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { formatInviteCode, inviteMessage } from '@/lib/invite';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

export default function InviteScreen() {
  const { Type } = useTheme();
  const styles = useStyles();
  const { household } = useSession();
  if (!household) return null;

  const share = async () => {
    try {
      const result = await Share.share({ message: inviteMessage(household.name, household.invite_code) });
      if (result.action === Share.sharedAction) haptic.success();
    } catch {
      haptic.error();
    }
  };

  return (
    <Screen
      step={{ current: 4, total: 4 }}
      footer={
        <>
          <Button title="Share invite" onPress={share} />
          <Button title="I'll do it later" variant="plain" onPress={() => router.push('/ready')} />
        </>
      }>
      <MascotGuide mood="excited" fill={0.8} message={`${household.name} is ready! Share this code so everyone sees the same pantry. Joining is free for them.`} />
      <Text style={Type.largeTitle}>Invite your family</Text>
      <View style={styles.codeCard}>
        <Text style={[Type.label, { color: '#E4E1FF' }]}>Your home code</Text>
        <Text style={styles.code} selectable accessibilityLabel={`Code ${household.invite_code.split('').join(' ')}`}>
          {formatInviteCode(household.invite_code)}
        </Text>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  codeCard: { backgroundColor: Colors.brand, borderRadius: Radius.card, paddingVertical: 24, alignItems: 'center', gap: 6 },
  code: { color: '#FFFFFF', fontSize: 38, fontWeight: '800', letterSpacing: 6, fontFamily: 'Menlo' },
}));
