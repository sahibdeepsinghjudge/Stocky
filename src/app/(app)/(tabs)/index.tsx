import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { BrandBar } from '@/components/brand-bar';
import { Button } from '@/components/button';
import { ItemIcon } from '@/components/item-icon';
import { asVariant, Mascot } from '@/components/mascot';
import { Meter } from '@/components/meter';
import { PantryPrompts } from '@/components/pantry-prompts';
import { StreakPill } from '@/components/streak';
import { Radius } from '@/constants/theme';
import { CATEGORY_LABELS, useCatalog } from '@/lib/catalog';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { useMembers } from '@/lib/members';
import { isRunningLow, stockLabel, stockOf, tones, type PantryItem, type Stock } from '@/lib/stock';
import { formatAmount } from '@/lib/units';
import { addToList, listEntryFor } from '@/lib/shopping';
import { usePantry } from '@/providers/pantry';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

type Row = { item: PantryItem; stock: Stock; category: string | null; aliases: string[] };

export default function PantryScreen() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { household } = useSession();
  const { items, loading, now, refresh } = usePantry();
  const catalog = useCatalog();
  const members = useMembers(household?.id);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const lowAlert = household?.low_alert_days ?? 2;

  const rows = useMemo<Row[]>(() => {
    const byId = new Map(catalog.map((c) => [c.id, c]));
    return items
      .map((item) => {
        const c = item.catalog_id ? byId.get(item.catalog_id) : undefined;
        return { item, stock: stockOf(item, lowAlert, now), category: c?.category ?? null, aliases: c?.aliases ?? [] };
      })
      .sort((a, b) => a.stock.remaining / a.item.daily_use / a.item.users_count - b.stock.remaining / b.item.daily_use / b.item.users_count);
  }, [items, catalog, lowAlert, now]);

  const categories = useMemo(() => [...new Set(rows.map((r) => r.category).filter((c): c is string => !!c))], [rows]);

  const q = query.trim().toLowerCase();
  const visible = rows.filter(
    (r) => (!category || r.category === category) && (!q || r.item.name.toLowerCase().includes(q) || r.aliases.some((a) => a.includes(q))),
  );
  const low = visible.filter((r) => isRunningLow(r.stock, lowAlert));
  const stocked = visible.filter((r) => !isRunningLow(r.stock, lowAlert));

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const today = new Date(now).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <BrandBar />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.brand} />}
        contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.date}>{today}</Text>
            <Text style={Type.largeTitle}>Pantry</Text>
          </View>
          <StreakPill />
          <View style={styles.avatars} accessibilityLabel={`${household?.name}, ${members.length} members`}>
            {members.slice(0, 3).map((m, i) => (
              <View key={m.user_id} style={[styles.avatar, { marginLeft: i ? -9 : 0 }]}>
                <Mascot size={28} variant={asVariant(m.mascot)} fill={0.6} tile />
              </View>
            ))}
          </View>
          <Pressable
            onPress={() => {
              haptic.tap();
              router.push('/add');
            }}
            accessibilityRole="button"
            accessibilityLabel="Add groceries"
            hitSlop={8}
            style={({ pressed }) => [styles.addButton, pressed && { transform: [{ scale: 0.92 }] }]}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.8} strokeLinecap="round">
              <Path d="M12 5v14M5 12h14" />
            </Svg>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color={Colors.brand} style={{ marginTop: 60 }} />
        ) : items.length === 0 ? (
          <EmptyPantry />
        ) : (
          <>
            <PantryPrompts />

            {low.length > 0 ? (
              <View>
                <View style={styles.sectionHeader}>
                  <Text style={Type.title}>Running low</Text>
                  <View style={styles.countPill}>
                    <Text style={styles.countText}>{low.length}</Text>
                  </View>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.lowRow} style={styles.bleed}>
                  {low.map((r) => (
                    // Two sibling buttons (open the item / add to list), never one inside the other:
                    // nested buttons are invalid in the web build.
                    <View key={r.item.id} style={styles.lowCard}>
                      <Pressable
                        onPress={() => openItem(r.item.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`${r.item.name}, ${stockLabel(r.stock)}`}
                        style={({ pressed }) => [{ gap: 10 }, pressed && { opacity: 0.7 }]}>
                        <ItemIcon emoji={r.item.emoji} name={r.item.name} category={r.category} size={56} />
                        <View style={{ gap: 2 }}>
                          <Text style={Type.headline} numberOfLines={1}>
                            {r.item.name}
                          </Text>
                          <Text style={[styles.status, { color: tones(Colors)[r.stock.tone].text }]}>{stockLabel(r.stock)}</Text>
                        </View>
                      </Pressable>
                      <ListButton row={r} />
                    </View>
                  ))}
                </ScrollView>
              </View>
            ) : (
              <View style={styles.allGood}>
                <Mascot size={52} mood="happy" fill={0.85} />
                <View style={{ flex: 1 }}>
                  <Text style={Type.headline}>All stocked up</Text>
                  <Text style={Type.footnote}>Nothing is running low right now.</Text>
                </View>
              </View>
            )}

            <View style={styles.search}>
              <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={Colors.inkSecondary} strokeWidth={2.4} strokeLinecap="round">
                <Circle cx={11} cy={11} r={7} />
                <Path d="M20 20l-3.5-3.5" />
              </Svg>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search your pantry"
                placeholderTextColor={Colors.inkSecondary}
                returnKeyType="search"
                clearButtonMode="while-editing"
                accessibilityLabel="Search your pantry"
                selectionColor={Colors.brand}
                style={styles.searchInput}
              />
            </View>

            {categories.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.bleed}>
                {[null, ...categories].map((c) => {
                  const on = category === c;
                  return (
                    <Pressable
                      key={c ?? 'all'}
                      onPress={() => {
                        haptic.select();
                        setCategory(c);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={[styles.chip, on && styles.chipOn]}>
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{c ? CATEGORY_LABELS[c] ?? c : 'All'}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {stocked.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={styles.sectionLabel}>Well stocked · {stocked.length}</Text>
                <View style={styles.listCard}>
                  {stocked.map((r, i) => (
                    <StockRow key={r.item.id} row={r} last={i === stocked.length - 1} />
                  ))}
                </View>
              </View>
            ) : visible.length === 0 ? (
              <Text style={[Type.callout, { textAlign: 'center', marginTop: 12 }]}>Nothing matches "{query}".</Text>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function ListButton({ row }: { row: Row }) {
  const { Colors } = useTheme();
  const styles = useStyles();
  const { list } = usePantry();
  const catalog = useCatalog();
  const listed = list.rows.some((r) => r.pantry_item_id === row.item.id || (row.item.catalog_id && r.catalog_id === row.item.catalog_id));
  return (
    <Pressable
      disabled={listed}
      onPress={async () => {
        try {
          list.upsertLocal(await addToList(row.item.household_id, listEntryFor(row.item, catalog.find((c) => c.id === row.item.catalog_id))));
          feedback.pop();
        } catch {
          haptic.error();
        }
      }}
      accessibilityRole="button"
      accessibilityLabel={listed ? `${row.item.name} is on the list` : `Add ${row.item.name} to the list`}
      style={({ pressed }) => [styles.listButton, listed && { backgroundColor: Colors.plentyTint }, pressed && { opacity: 0.6 }]}>
      <Text style={[styles.listButtonText, listed && { color: Colors.plenty }]}>{listed ? 'On list' : '+ List'}</Text>
    </Pressable>
  );
}

const openItem = (id: string) => {
  haptic.tap();
  router.push({ pathname: '/item/[id]', params: { id } });
};

function StockRow({ row, last }: { row: Row; last: boolean }) {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { item, stock } = row;
  const tone = tones(Colors)[stock.tone];
  return (
    <Pressable
      onPress={() => openItem(item.id)}
      style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && { opacity: 0.6 }]}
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
    </Pressable>
  );
}

function EmptyPantry() {
  const { Type } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      <Mascot size={120} mood="thinking" fill={0.08} />
      <Text style={[Type.title, { textAlign: 'center' }]}>Your pantry is empty</Text>
      <Text style={[Type.callout, { textAlign: 'center' }]}>Add what's in your kitchen. Stocky works out how long each thing lasts.</Text>
      <Button title="Add groceries" onPress={() => router.push('/add')} style={{ alignSelf: 'stretch', marginTop: 6 }} />
    </View>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  root: { flex: 1, backgroundColor: Colors.ground },
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 16 },
  bleed: { marginHorizontal: -20 },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingTop: 4 },
  date: { ...Type.label, textTransform: 'uppercase', letterSpacing: 0.3 },
  avatars: { flexDirection: 'row', paddingBottom: 6 },
  avatar: { borderRadius: 9, borderWidth: 2, borderColor: Colors.ground },
  addButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  countPill: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: '#FFB020', alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 13, fontWeight: '800', color: '#1C1C1E' },
  lowRow: { paddingHorizontal: 20, gap: 12 },
  lowCard: { width: 148, backgroundColor: Colors.card, borderRadius: Radius.card, padding: 14, gap: 10 },
  status: { fontSize: 13, fontWeight: '700' },
  listButton: { height: 32, borderRadius: 16, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  listButtonText: { fontSize: 14, fontWeight: '600', color: Colors.brandText },
  allGood: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: Colors.card, borderRadius: Radius.card, padding: 14 },
  search: { height: 40, borderRadius: 12, backgroundColor: Colors.field, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontSize: 17, color: Colors.ink, height: 40 },
  chips: { paddingHorizontal: 20, gap: 8 },
  chip: { height: 34, paddingHorizontal: 16, borderRadius: 17, backgroundColor: Colors.card, justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.ink },
  chipText: { fontSize: 15, fontWeight: '500', color: Colors.ink },
  chipTextOn: { color: Colors.ground, fontWeight: '600' },
  sectionLabel: { ...Type.label, textTransform: 'uppercase', letterSpacing: 0.3, marginLeft: 4 },
  listCard: { backgroundColor: Colors.card, borderRadius: Radius.card, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.hairline },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  rowBottom: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  days: { fontSize: 15, fontWeight: '700' },
  empty: { alignItems: 'center', gap: 10, backgroundColor: Colors.card, borderRadius: Radius.card, padding: 24, marginTop: 8 },
}));
