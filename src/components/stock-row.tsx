import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';

import { ItemIcon } from '@/components/item-icon';
import { Meter } from '@/components/meter';
import { PressableScale } from '@/components/pressable-scale';
import { Ease, Motion } from '@/constants/motion';
import { useCatalog } from '@/lib/catalog';
import { notify } from '@/lib/confirm';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import type { PantryRow } from '@/lib/pantry-rows';
import { addToList, listEntryFor } from '@/lib/shopping';
import { stockLabel, tones } from '@/lib/stock';
import { friendlyError } from '@/lib/supabase';
import { formatAmount } from '@/lib/units';
import { usePantry } from '@/providers/pantry';
import { makeStyles, useTheme } from '@/providers/theme';

// Pantry rows shared by the Pantry tab and a shelf's own screen.

// "+ List" → "✓ On list": the confirmation slides up into place and settles, no overshoot.
const LISTED = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 10 }, { scale: 0.9 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing: Ease.out },
}).duration(260);

export function ListButton({ row }: { row: PantryRow }) {
  const { Colors } = useTheme();
  const styles = useStyles();
  const { list } = usePantry();
  const catalog = useCatalog();
  // Shows "On list" the moment you tap; the save runs behind it and only undoes this if it fails.
  const [pending, setPending] = useState(false);
  const listed = pending || list.rows.some((r) => r.pantry_item_id === row.item.id || (row.item.catalog_id && r.catalog_id === row.item.catalog_id));
  return (
    <PressableScale
      disabled={listed}
      onPress={async () => {
        setPending(true);
        feedback.pop();
        try {
          list.upsertLocal(await addToList(row.item.household_id, listEntryFor(row.item, catalog.find((c) => c.id === row.item.catalog_id))));
        } catch (e) {
          setPending(false);
          haptic.error();
          notify("Couldn't add that", friendlyError(e));
        }
      }}
      accessibilityRole="button"
      accessibilityLabel={listed ? `${row.item.name} is on the list` : `Add ${row.item.name} to the list`}
      style={[styles.listButton, listed && { backgroundColor: Colors.plentyTint }]}>
      {/* Keyed so "+ List" → "On list" pops in instead of just swapping. */}
      <Animated.Text key={listed ? 'on' : 'off'} entering={listed ? LISTED : Motion.enter} style={[styles.listButtonText, listed && { color: Colors.plenty }]}>
        {listed ? '✓ On list' : '+ List'}
      </Animated.Text>
    </PressableScale>
  );
}

export const openItem = (id: string) => {
  haptic.tap();
  router.push({ pathname: '/item/[id]', params: { id } });
};

export function StockRow({ row, last }: { row: PantryRow; last: boolean }) {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { item, stock } = row;
  const tone = tones(Colors)[stock.tone];
  return (
    <PressableScale
      onPress={() => openItem(item.id)}
      pressedScale={0.98}
      style={[styles.row, !last && styles.rowDivider]}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${stockLabel(stock)}, about ${formatAmount(stock.remaining, item.unit, item.count_noun)} left`}>
      <ItemIcon emoji={item.emoji} name={item.name} category={row.category} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={styles.rowTop}>
          <Text style={Type.headline} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={[styles.days, { color: tone.text }]}>{stockLabel(stock, true)}</Text>
        </View>
        <View style={styles.rowBottom}>
          <Text style={Type.footnote}>
            {formatAmount(stock.remaining, item.unit, item.count_noun)} left · {item.users_count} {item.users_count === 1 ? 'person' : 'people'}
          </Text>
          <Meter fraction={stock.fraction} color={tone.bar} />
        </View>
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  listButton: { height: 32, minWidth: 84, paddingHorizontal: 12, borderRadius: 16, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  listButtonText: { fontSize: 14, fontWeight: '600', color: Colors.brandText },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.hairline },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  rowBottom: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  days: { fontSize: 15, fontWeight: '700' },
}));
