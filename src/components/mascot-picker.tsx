import { Pressable, ScrollView, Text, View } from 'react-native';

import { MASCOT_VARIANT_IDS, MASCOT_VARIANTS, Mascot, type MascotVariant } from '@/components/mascot';
import { feedback } from '@/lib/feedback';
import { makeStyles, useTheme } from '@/providers/theme';

/** "Pick your Stocky": a row of colour variants; the chosen one gets a ring and a little cheer. */
export function MascotPicker({ value, onChange }: { value: MascotVariant; onChange: (v: MascotVariant) => void }) {
  const { Type } = useTheme();
  const styles = useStyles();
  return (
    <View style={{ gap: 10 }}>
      <Text style={Type.label}>Pick your Stocky</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.bleed} accessibilityRole="radiogroup">
        {MASCOT_VARIANT_IDS.map((id) => {
          const on = id === value;
          return (
            <Pressable
              key={id}
              onPress={() => {
                if (on) return;
                feedback.chirp();
                onChange(id);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${MASCOT_VARIANTS[id].label} Stocky`}
              style={styles.option}>
              <View style={[styles.ring, on && { borderColor: MASCOT_VARIANTS[id].tile }]}>
                <Mascot size={56} variant={id} mood={on ? 'excited' : 'happy'} fill={0.6} tile />
              </View>
              <Text style={[Type.footnote, on && styles.labelOn]}>{MASCOT_VARIANTS[id].label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((Colors) => ({
  bleed: { marginHorizontal: -20 },
  row: { paddingHorizontal: 20, gap: 12 },
  option: { alignItems: 'center', gap: 6 },
  ring: { padding: 3, borderRadius: 20, borderWidth: 3, borderColor: 'transparent' },
  labelOn: { color: Colors.ink, fontWeight: '700' },
}));
