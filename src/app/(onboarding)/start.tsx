import { Redirect, router } from 'expo-router';
import { Text } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { ChoiceCard } from '@/components/choice-card';
import { Mascot } from '@/components/mascot';
import { MascotGuide } from '@/components/mascot-guide';
import { Screen } from '@/components/screen';
import { useSession } from '@/providers/session';
import { useTheme } from '@/providers/theme';

export default function StartScreen() {
  const { household, role } = useSession();
  // Already in a home (e.g. swiped back after creating or joining it): move forward instead of
  // showing a form that can only fail with "You already belong to a home".
  if (household) return <Redirect href={role === 'owner' ? '/invite' : '/ready'} />;
  return <StartForm />;
}

function StartForm() {
  const { Colors, Type } = useTheme();
  const { profile } = useSession();
  const firstName = profile?.display_name?.split(' ')[0];

  return (
    <Screen back step={{ current: 2, total: 4 }}>
      <MascotGuide
        mood="happy"
        fill={0.5}
        message={`${firstName ? `Nice to meet you, ${firstName}! ` : ''}Everyone in a home shares one pantry and one shopping list.`}
      />
      <Text style={Type.largeTitle}>Let's set up your home</Text>
      <ChoiceCard
        title="Start a new home"
        subtitle="You'll get a code to invite your family."
        icon={<Mascot size={46} mood="happy" fill={0.6} />}
        onPress={() => router.push('/create')}
      />
      <ChoiceCard
        title="Join my family"
        subtitle="Someone already uses Stocky? Enter their code."
        icon={
          <Svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke={Colors.brandText} strokeWidth={2.2} strokeLinecap="round">
            <Circle cx={9} cy={8} r={3.5} />
            <Path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
            <Circle cx={17} cy={9} r={2.5} />
            <Path d="M16 14.5a5 5 0 0 1 6 5" />
          </Svg>
        }
        onPress={() => router.push('/join')}
      />
    </Screen>
  );
}
