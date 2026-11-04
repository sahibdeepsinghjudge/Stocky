import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { BrandBar } from '@/components/brand-bar';
import { Button } from '@/components/button';
import { ItemIcon } from '@/components/item-icon';
import { asVariant, Mascot } from '@/components/mascot';
import { PantryPrompts } from '@/components/pantry-prompts';
import { PressableScale } from '@/components/pressable-scale';
import { ShelfGrid } from '@/components/shelf-grid';
import { ListButton, openItem, StockRow } from '@/components/stock-row';
import { StreakPill } from '@/components/streak';
import { Motion } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { confirmDialog, notify } from '@/lib/confirm';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { useMembers } from '@/lib/members';
import { shelvesOf, usePantryRows } from '@/lib/pantry-rows';
import { friendlyError } from '@/lib/supabase';
import { isRunningLow, stockLabel, tones } from '@/lib/stock';
import { useTabBarScroll, useTabBarSpace } from '@/lib/tab-bar';
import { usePantry } from '@/providers/pantry';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

export default function PantryScreen() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { household } = useSession();
  const { items, loading, refresh, pausedSince, setPaused } = usePantry();
  const members = useMembers(household?.id);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const tabScroll = useTabBarScroll();
  const tabSpace = useTabBarSpace();

  const { rows, lowAlert } = usePantryRows();
  const shelves = useMemo(() => shelvesOf(rows, lowAlert), [rows, lowAlert]);

  const q = query.trim().toLowerCase();
  const visible = q ? rows.filter((r) => r.item.name.toLowerCase().includes(q) || r.aliases.some((a) => a.includes(q))) : rows;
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

            {q ? (
              // Searching: one flat list of matches, so nothing hides inside a shelf.
              stocked.length > 0 ? (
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
              ) : null
            ) : (
              <View style={{ gap: 10 }}>
                <View style={styles.sectionHeader}>
                  <Text style={Type.title}>Shelves</Text>
                  <Text style={[Type.footnote, { marginLeft: 'auto' }]}>
                    {rows.length} {rows.length === 1 ? 'item' : 'items'}
                  </Text>
                </View>
                <ShelfGrid shelves={shelves} />
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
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
  allGood: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: Colors.card, borderRadius: Radius.card, padding: 14 },
  search: { height: 40, borderRadius: 12, backgroundColor: Colors.field, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontSize: 17, color: Colors.ink, height: 40 },
  sectionLabel: { ...Type.label, textTransform: 'uppercase', letterSpacing: 0.3, marginLeft: 4 },
  listCard: { backgroundColor: Colors.card, borderRadius: Radius.card, paddingHorizontal: 16 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.hairline },
  empty: { alignItems: 'center', gap: 10, backgroundColor: Colors.card, borderRadius: Radius.card, padding: 24, marginTop: 8 },
}));
