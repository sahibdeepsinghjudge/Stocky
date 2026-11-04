import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { BrandBar } from '@/components/brand-bar';
import { Button } from '@/components/button';
import { ItemIcon } from '@/components/item-icon';
import { asVariant, Mascot } from '@/components/mascot';
import { Meter } from '@/components/meter';
import { PantryPrompts } from '@/components/pantry-prompts';
import { PressableScale } from '@/components/pressable-scale';
import { StreakPill } from '@/components/streak';
import { Ease, Motion } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { CATEGORY_LABELS, useCatalog } from '@/lib/catalog';
import { confirmDialog, notify } from '@/lib/confirm';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { useMembers } from '@/lib/members';
import { friendlyError } from '@/lib/supabase';
import { isRunningLow, stockLabel, stockOf, tones, type PantryItem, type Stock } from '@/lib/stock';
import { formatAmount } from '@/lib/units';
import { addToList, listEntryFor } from '@/lib/shopping';
import { useTabBarScroll, useTabBarSpace } from '@/lib/tab-bar';
import { usePantry } from '@/providers/pantry';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

type Row = { item: PantryItem; stock: Stock; category: string | null; aliases: string[] };

export default function PantryScreen() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { household } = useSession();
  const { items, loading, now, refresh, pausedSince, setPaused } = usePantry();
  const catalog = useCatalog();
  const members = useMembers(household?.id);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const lowAlert = household?.low_alert_days ?? 2;
  const tabScroll = useTabBarScroll();
  const tabSpace = useTabBarSpace();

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

  const togglePause = async () => {
    const pause = pausedSince === null;
    if (
      pause &&
      !(await confirmDialog({
        title: 'Pause usage?',
        message: "Going away? Stock won't go down and Stocky won't remind anyone until you resume. It's paused for the whole family.",
        confirm: 'Pause',
      }))
    )
      return;
    // The banner and frozen stock show straight away; the home catches up in the background.
    if (pause) haptic.select();
    else feedback.yay();
    try {
      await setPaused(pause);
    } catch (e) {
      haptic.error();
      notify("Couldn't change that", friendlyError(e));
    }
  };


  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <BrandBar />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        {...tabScroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.brand} />}
        contentContainerStyle={[styles.content, { paddingBottom: tabSpace + 16 }]}>
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={Type.largeTitle}>Pantry</Text>
            {/* Whose pantry this is, and that the family shares it. */}
            <View style={styles.family} accessible accessibilityLabel={`${household?.name}, shared by ${members.length} ${members.length === 1 ? 'person' : 'people'}`}>
              <View style={styles.avatars}>
                {members.slice(0, 3).map((m, i) => (
                  <View key={m.user_id} style={[styles.avatar, { marginLeft: i ? -7 : 0 }]}>
                    <Mascot size={20} variant={asVariant(m.mascot)} fill={0.6} tile />
                  </View>
                ))}
              </View>
              <Text style={Type.footnote} numberOfLines={1}>
                {household?.name}
              </Text>
            </View>
          </View>
          <StreakPill />
          {items.length ? (
            <PressableScale
              onPress={togglePause}
              accessibilityRole="button"
              accessibilityLabel={pausedSince === null ? 'Pause usage' : 'Resume usage'}
              hitSlop={6}
              style={[styles.pauseButton, pausedSince !== null && { backgroundColor: Colors.brandTint }]}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill={Colors.brandText} stroke="none">
                {pausedSince === null ? <Path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <Path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />}
              </Svg>
            </PressableScale>
          ) : null}
          <PressableScale
            pressedScale={0.9}
            onPress={() => {
              haptic.tap();
              router.push('/add');
            }}
            accessibilityRole="button"
            accessibilityLabel="Add groceries"
            hitSlop={8}
            style={styles.addButton}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.8} strokeLinecap="round">
              <Path d="M12 5v14M5 12h14" />
            </Svg>
          </PressableScale>
        </View>

        {pausedSince !== null ? (
          // Fade in only: an exit or layout animation here leaves a floating copy over the blocks below
          // while they reflow (they aren't animated), which showed as the banner overlapping them.
          <Animated.View entering={Motion.enter} style={styles.paused}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={Type.headline}>Usage paused</Text>
              <Text style={Type.footnote}>
                Since {new Date(pausedSince).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}. Stock isn't going down and reminders are off.
              </Text>
            </View>
            <Button title="Resume" onPress={togglePause} style={styles.resume} />
          </Animated.View>
        ) : null}

        {/* Search sits up top, right under the paused banner, so it's the first thing you can reach. */}
        {!loading && items.length > 0 ? (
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
        ) : null}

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
                {/* A vertical list: the most important things in the app are never scrolled off to the side. */}
                <View style={styles.listCard}>
                  {low.map((r, i) => (
                    // Two sibling buttons (open the item / add to list), never one inside the other:
                    // nested buttons are invalid in the web build.
                    <View key={r.item.id} style={[styles.lowRow, i < low.length - 1 && styles.rowDivider]}>
                      <PressableScale
                        onPress={() => openItem(r.item.id)}
                        pressedScale={0.98}
                        accessibilityRole="button"
                        accessibilityLabel={`${r.item.name}, ${stockLabel(r.stock)}`}
                        style={styles.lowMain}>
                        <ItemIcon emoji={r.item.emoji} name={r.item.name} category={r.category} size={44} />
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={Type.headline} numberOfLines={1}>
                            {r.item.name}
                          </Text>
                          <Text style={[styles.status, { color: tones(Colors)[r.stock.tone].text }]}>{stockLabel(r.stock)}</Text>
                        </View>
                      </PressableScale>
                      <ListButton row={r} />
                    </View>
                  ))}
                </View>
              </View>
            ) : q ? null : (
              <View style={styles.allGood}>
                <Mascot size={52} mood="happy" fill={0.85} />
                <View style={{ flex: 1 }}>
                  <Text style={Type.headline}>All stocked up</Text>
                  <Text style={Type.footnote}>Nothing is running low right now.</Text>
                </View>
              </View>
            )}

            {categories.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.bleed}>
                {[null, ...categories].map((c) => {
                  const on = category === c;
                  return (
                    <PressableScale
                      key={c ?? 'all'}
                      onPress={() => {
                        haptic.select();
                        setCategory(c);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={[styles.chip, on && styles.chipOn]}>
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{c ? CATEGORY_LABELS[c] ?? c : 'All'}</Text>
                    </PressableScale>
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

// "+ List" → "✓ On list": the confirmation slides up into place and settles, no overshoot.
const LISTED = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 10 }, { scale: 0.9 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing: Ease.out },
}).duration(260);

function ListButton({ row }: { row: Row }) {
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

function EmptyPantry() {
  const { Type } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      <Mascot size={120} mood="thinking" fill={0.08} />
      <Text style={[Type.title, { textAlign: 'center' }]}>Your pantry is empty</Text>
      <Text style={[Type.callout, { textAlign: 'center' }]}>Tick off what's in your kitchen in one go, or paste a list from WhatsApp. Stocky works out how long each thing lasts.</Text>
      <Button title="Tick off what you have" onPress={() => router.push('/add')} style={{ alignSelf: 'stretch', marginTop: 6 }} />
      <Button title="Paste a shopping list" variant="secondary" onPress={() => router.push({ pathname: '/add', params: { mode: 'paste' } })} style={{ alignSelf: 'stretch' }} />
    </View>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  root: { flex: 1, backgroundColor: Colors.ground },
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 16 },
  bleed: { marginHorizontal: -20 },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingTop: 4 },
  avatars: { flexDirection: 'row' },
  avatar: { borderRadius: 7, borderWidth: 1.5, borderColor: Colors.ground },
  pauseButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  paused: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.brandTint, borderRadius: Radius.card, padding: 14 },
  resume: { height: 40, paddingHorizontal: 16 },
  addButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.brand, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  countPill: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: '#FFB020', alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 13, fontWeight: '800', color: '#1C1C1E' },
  lowRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  lowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  family: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  status: { fontSize: 13, fontWeight: '700' },
  listButton: { height: 32, minWidth: 84, paddingHorizontal: 12, borderRadius: 16, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center' },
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
