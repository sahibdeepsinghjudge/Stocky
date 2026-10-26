import { Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/providers/theme';

// Soft category tiles; in dark mode the same hues at low strength on the dark card.
const DARK_TINTS: Record<string, string> = {
  dairy: '#1A2333',
  staples: '#2E2614',
  spices: '#331C19',
  drinks: '#2B231C',
  veggies: '#16291A',
  fruits: '#2E2716',
  snacks: '#2D2318',
  cleaning: '#142A33',
  personal: '#2D1B2C',
};

const TINTS: Record<string, string> = {
  dairy: '#EEF4FF',
  staples: '#FFF4DE',
  spices: '#FFEDEA',
  drinks: '#F6EFE8',
  veggies: '#EAF6EA',
  fruits: '#FFF6E3',
  snacks: '#FCF1E3',
  cleaning: '#E9F6FC',
  personal: '#F8EEF7',
};

type Props = { emoji: string | null; name: string; category?: string | null; size?: number };

/** Emoji on a soft tile; falls back to the first letter for custom items. */
export function ItemIcon({ emoji, name, category, size = 46 }: Props) {
  const { Colors, scheme } = useTheme();
  const styles = useStyles();
  const bg = (category && (scheme === 'dark' ? DARK_TINTS : TINTS)[category]) || Colors.brandTint;
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg }]} importantForAccessibility="no-hide-descendants">
      {emoji ? (
        <Text style={{ fontSize: size * 0.55 }}>{emoji}</Text>
      ) : (
        <Text style={[styles.letter, { fontSize: size * 0.45 }]}>{name.trim().charAt(0).toUpperCase()}</Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  tile: { alignItems: 'center', justifyContent: 'center' },
  letter: { fontWeight: '800', color: Colors.brandText },
}));
