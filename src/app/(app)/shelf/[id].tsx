import { useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { categoryTint } from '@/components/item-icon';
import { Mascot } from '@/components/mascot';
import { Screen } from '@/components/screen';
import { StockRow } from '@/components/stock-row';
import { Ease } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { AISLE_EMOJI } from '@/lib/categorize';
import { shelfLabel, usePantryRows } from '@/lib/pantry-rows';
import { isRunningLow } from '@/lib/stock';
import { makeStyles, useTheme } from '@/providers/theme';

/** One pantry shelf (an aisle such as Dairy): everything on it, most urgent first. */
export default function ShelfScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { Colors, Type, scheme } = useTheme();
  const styles = useStyles();
  const { rows, lowAlert } = usePantryRows();
  const shelf = rows.filter((r) => r.category === id);
  const low = shelf.filter((r) => isRunningLow(r.stock, lowAlert));
  const stocked = shelf.filter((r) => !isRunningLow(r.stock, lowAlert));
  const label = shelfLabel(id);

  return (
    <Screen back>
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: categoryTint(id, scheme) ?? Colors.brandTint }]}>
          <Text style={styles.badgeEmoji}>{AISLE_EMOJI[id] ?? AISLE_EMOJI.other}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={Type.largeTitle} numberOfLines={1}>
            {label}
          </Text>
          <Text style={Type.footnote}>
            {shelf.length} {shelf.length === 1 ? 'item' : 'items'}
            {low.length ? ` · ${low.length} running low` : ' · all stocked'}
          </Text>
        </View>
      </View>

      {shelf.length === 0 ? (
        // The last thing on this shelf was removed while it was open.
        <View style={styles.empty}>
          <Mascot size={88} mood="thinking" fill={0.08} />
          <Text style={[Type.callout, { textAlign: 'center' }]}>Nothing on this shelf any more.</Text>
        </View>
      ) : null}

      {[
        { key: 'low', title: 'Running low', rows: low },
        { key: 'stocked', title: 'Well stocked', rows: stocked },
      ].map((group, g) =>
        group.rows.length ? (
          <Animated.View key={group.key} entering={FadeInDown.duration(320).delay(g * 70).easing(Ease.out)} style={{ gap: 8 }}>
            <Text style={styles.sectionLabel}>
              {group.title} · {group.rows.length}
            </Text>
            <View style={styles.listCard}>
              {group.rows.map((r, i) => (
                <StockRow key={r.item.id} row={r} last={i === group.rows.length - 1} />
              ))}
            </View>
          </Animated.View>
        ) : null,
      )}
    </Screen>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  badge: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  badgeEmoji: { fontSize: 32 },
  sectionLabel: { ...Type.label, textTransform: 'uppercase', letterSpacing: 0.3, marginLeft: 4 },
  listCard: { backgroundColor: Colors.card, borderRadius: Radius.card, paddingHorizontal: 16 },
  empty: { alignItems: 'center', gap: 10, backgroundColor: Colors.card, borderRadius: Radius.card, padding: 24 },
}));
