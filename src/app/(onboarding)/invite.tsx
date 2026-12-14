import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { MascotGuide } from '@/components/mascot-guide';
import { Screen } from '@/components/screen';
import { Radius } from '@/constants/theme';
import { familyInviteLink, formatInviteCode, inviteMessage } from '@/lib/invite';
import { shareOnWhatsApp, shareText } from '@/lib/share';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

export default function InviteScreen() {
  const { Type } = useTheme();
  const styles = useStyles();
  const { household } = useSession();
  if (!household) return null;

  const message = inviteMessage(household.name, household.invite_code);

  return (
    <Screen
      step={{ current: 4, total: 4 }}
      footer={
        <>
          <Button title="Send on WhatsApp" variant="whatsapp" onPress={() => shareOnWhatsApp(message)} />
          <Button title="Other ways to share" variant="secondary" onPress={() => shareText(message)} />
          <Button title="I'll do it later" variant="plain" onPress={() => router.push('/ready')} />
        </>
      }>
      <MascotGuide mood="excited" fill={0.8} message={`${household.name} is ready! Stocky works best when everyone's in: whoever finishes the milk can tell everyone. Joining is free.`} />
      <Text style={Type.largeTitle}>Invite your family</Text>
      <View style={styles.codeCard}>
        <Text style={[Type.label, { color: '#E4E1FF' }]}>Your home code</Text>
        <Text style={styles.code} selectable accessibilityLabel={`Code ${household.invite_code.split('').join(' ')}`}>
          {formatInviteCode(household.invite_code)}
        </Text>
        <Text style={styles.link} numberOfLines={1}>
          {familyInviteLink(household.invite_code).replace(/^https:\/\//, '')}
        </Text>
      </View>
      <Text style={[Type.footnote, { textAlign: 'center' }]}>They tap the link, sign in with their email and they're in. No code to type.</Text>
    </Screen>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  codeCard: { backgroundColor: Colors.brand, borderRadius: Radius.card, paddingVertical: 24, alignItems: 'center', gap: 6 },
  link: { color: '#E4E1FF', fontSize: 14, fontWeight: '600', marginTop: 2 },
  code: { color: '#FFFFFF', fontSize: 38, fontWeight: '800', letterSpacing: 6, fontFamily: 'Menlo' },
}));
