import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/button';
import { ItemIcon } from '@/components/item-icon';
import { Mascot } from '@/components/mascot';
import { Screen } from '@/components/screen';
import { Radius } from '@/constants/theme';
import { useCatalog } from '@/lib/catalog';
import { feedback } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { parseList } from '@/lib/parse-list';
import { addToList, finishShopping, listEntryFor, listEntryForCatalog, removeFromList, setDone, type ShoppingItem } from '@/lib/shopping';
import { isRunningLow, stockLabel, stockOf } from '@/lib/stock';
import { isFreeLimitError } from '@/lib/purchases';
import { friendlyError } from '@/lib/supabase';
import { formatAmount } from '@/lib/units';
import { usePantry } from '@/providers/pantry';
import { useSession } from '@/providers/session';
import { makeStyles, useTheme } from '@/providers/theme';

export default function ShoppingListScreen() {
  const { Colors, Type } = useTheme();
  const styles = useStyles();
  const { household } = useSession();
  const { items: pantry, now, list, upsertLocal } = usePantry();
  const catalog = useCatalog();
  const [draft, setDraft] = useState('');
  const [removed, setRemoved] = useState<ShoppingItem | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!household) return null;
  const lowAlert = household.low_alert_days;

  const rows = [...list.rows].sort((a, b) => Number(a.done) - Number(b.done) || a.created_at.localeCompare(b.created_at));
  const toBuy = rows.filter((r) => !r.done).length;
  const inCart = rows.length - toBuy;
  const category = (catalogId: string | null) => catalog.find((c) => c.id === catalogId)?.category ?? null;

  const onList = (pantryId: string, catalogId: string | null) =>
    list.rows.some((r) => r.pantry_item_id === pantryId || (catalogId && r.catalog_id === catalogId));

  const suggestions = pantry
    .map((item) => ({ item, stock: stockOf(item, lowAlert, now) }))
    .filter(({ item, stock }) => isRunningLow(stock, lowAlert) && !onList(item.id, item.catalog_id))
    .sort((a, b) => a.stock.remaining - b.stock.remaining);

  const run = async (work: () => Promise<void>) => {
    setError(null);
    try {
      await work();
    } catch (e) {
      haptic.error();
      if (isFreeLimitError(e)) router.push('/unlock');
      else setError(friendlyError(e));
    }
  };

  const suggest = (ids: string[]) =>
    run(async () => {
      for (const id of ids) {
        const item = pantry.find((p) => p.id === id)!;
        list.upsertLocal(await addToList(household.id, listEntryFor(item, catalog.find((c) => c.id === item.catalog_id))));
      }
      feedback.pop();
    });

  const addTyped = () =>
    run(async () => {
      const lines = parseList(draft, catalog);
      if (!lines.length) return;
      let skipped = 0;
      for (const line of lines) {
        const inPantry = line.item ? pantry.find((p) => p.catalog_id === line.item!.id) : undefined;
        const duplicate = list.rows.some((r) => (line.item ? r.catalog_id === line.item.id : r.name.toLowerCase() === line.name.toLowerCase()));
        if (duplicate) {
          skipped++;
          continue;
        }
        const entry = inPantry
          ? { ...listEntryFor(inPantry), amount: line.amount }
          : line.item
            ? listEntryForCatalog(line.item, line.amount)
            : { pantry_item_id: null, catalog_id: null, name: line.name, emoji: null, unit: 'pcs' as const, count_noun: null, amount: line.amount };
        list.upsertLocal(await addToList(household.id, entry));
      }
      setDraft('');
      if (skipped) {
        haptic.warning();
        setMessage(`${skipped === 1 ? 'That item is' : `${skipped} items are`} already on the list.`);
      } else {
        feedback.pop();
        setMessage(null);
      }
    });

  const toggle = (row: ShoppingItem) =>
    run(async () => {
      if (row.done) haptic.select();
      else feedback.tick();
      list.upsertLocal({ ...row, done: !row.done }); // Optimistic: the tick should feel instant.
      try {
        list.upsertLocal(await setDone(row, !row.done));
      } catch (e) {
        list.upsertLocal(row);
        throw e;
      }
    });

  // Delete straight away (it's only a list), with Undo in case of a slip.
  const remove = (row: ShoppingItem) =>
    run(async () => {
      haptic.tap();
      list.removeLocal(row.id);
      try {
        await removeFromList(row);
      } catch (e) {
        list.upsertLocal(row);
        throw e;
      }
      setRemoved(row);
      setMessage(null);
    });

  const undoRemove = () =>
    run(async () => {
      if (!removed) return;
      const { pantry_item_id, catalog_id, name, emoji, unit, count_noun, amount } = removed;
      list.upsertLocal(await addToList(household.id, { pantry_item_id, catalog_id, name, emoji, unit, count_noun, amount } as Parameters<typeof addToList>[1]));
      setRemoved(null);
    });

  const finish = () =>
    run(async () => {
      setFinishing(true);
      try {
        const count = await finishShopping({
          householdId: household.id,
          lowAlertDays: lowAlert,
          peopleCount: household.people_count,
          bought: rows.filter((r) => r.done),
          pantry,
          catalog,
          onRestocked: (row, listId) => {
            upsertLocal(row);
            list.removeLocal(listId);
          },
        });
        feedback.yay();
        setMessage(`${count} ${count === 1 ? 'item' : 'items'} restocked in your pantry.`);
      } finally {
        setFinishing(false);
      }
    });

  const shareList = () => {
    const text = rows
      .filter((r) => !r.done)
      .map((r) => `• ${r.name} — ${formatAmount(r.amount, r.unit, r.count_noun)}`)
      .join('\n');
    Share.share({ message: `${household.name} shopping list:\n${text}` });
  };

  return (
    <Screen footer={inCart ? <Button title={`Done shopping · restock ${inCart}`} onPress={finish} loading={finishing} /> : undefined}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>{rows.length ? `${toBuy} to buy · ${inCart} in cart` : household.name}</Text>
          <Text style={Type.largeTitle}>Shopping List</Text>
        </View>
        {toBuy ? (
          <Pressable onPress={shareList} hitSlop={8} accessibilityRole="button" accessibilityLabel="Share list" style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={Colors.brandText} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
            </Svg>
          </Pressable>
        ) : null}
      </View>

      {removed ? (
        <View style={[styles.message, styles.removed]} accessibilityLiveRegion="polite">
          <Text style={[styles.messageText, { color: Colors.ink, flex: 1 }]}>{removed.name} removed from the list.</Text>
          <Pressable onPress={undoRemove} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>Undo</Text>
          </Pressable>
        </View>
      ) : message ? (
        <View style={styles.message} accessibilityLiveRegion="polite">
          <Text style={styles.messageText}>{message}</Text>
        </View>
      ) : null}

      <View style={styles.addCard}>
        <Text style={Type.headline}>Add to the list</Text>
        <View style={styles.addRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="e.g. paneer 200g, eggs 12"
            placeholderTextColor={Colors.inkTertiary}
            returnKeyType="done"
            onSubmitEditing={addTyped}
            submitBehavior="submit"
            autoCorrect={false}
            selectionColor={Colors.brand}
            accessibilityLabel="Item to add"
            style={styles.addInput}
          />
          <Button title="Add" onPress={addTyped} disabled={!draft.trim()} style={styles.addSubmit} />
        </View>
        <Text style={Type.footnote}>Type one item or several, separated by commas.</Text>
      </View>

      {suggestions.length ? (
        <View style={styles.suggest}>
          <View style={styles.suggestHead}>
            <Text style={styles.suggestTitle}>You might be short on</Text>
            {suggestions.length > 1 ? (
              <Pressable onPress={() => suggest(suggestions.map((s) => s.item.id))} hitSlop={8} accessibilityRole="button">
                <Text style={styles.link}>Add all</Text>
              </Pressable>
            ) : null}
          </View>
          {suggestions.map(({ item, stock }) => (
            <View key={item.id} style={styles.suggestRow}>
              <ItemIcon emoji={item.emoji} name={item.name} category={category(item.catalog_id)} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={Type.headline}>{item.name}</Text>
                <Text style={[Type.footnote, { color: Colors.soon }]}>{stockLabel(stock)}</Text>
              </View>
              <Pressable onPress={() => suggest([item.id])} style={({ pressed }) => [styles.addPill, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={`Add ${item.name} to the list`}>
                <Text style={styles.addPillText}>+ Add</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {rows.length ? (
      <View style={styles.card}>
        {rows.map((row) => (
          // Tick and delete are sibling buttons (nested buttons are invalid in the web build).
          <View key={row.id} style={[styles.row, row === rows[0] && { borderTopWidth: 0 }]}>
            <Pressable onPress={() => toggle(row)} style={styles.rowTap} accessibilityRole="checkbox" accessibilityState={{ checked: row.done }} accessibilityLabel={row.name}>
              <View style={[styles.check, row.done && styles.checkOn]}>
                {row.done ? (
                  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M5 12.5l4.5 4.5L19 7.5" />
                  </Svg>
                ) : null}
              </View>
              <View style={{ opacity: row.done ? 0.45 : 1 }}>
                <ItemIcon emoji={row.emoji} name={row.name} category={category(row.catalog_id)} size={38} />
              </View>
              <Text style={[styles.name, row.done && styles.nameDone]} numberOfLines={1}>
                {row.name}
              </Text>
              <Text style={Type.callout}>{formatAmount(row.amount, row.unit, row.count_noun)}</Text>
            </Pressable>
            <Pressable onPress={() => remove(row)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Delete ${row.name}`} style={({ pressed }) => [styles.delete, pressed && { opacity: 0.5 }]}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={Colors.inkTertiary} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
              </Svg>
            </Pressable>
          </View>
        ))}
      </View>
      ) : null}

      {!rows.length && !suggestions.length ? (
        <View style={styles.empty}>
          <Mascot size={96} mood="happy" fill={0.85} />
          <Text style={[Type.callout, { textAlign: 'center' }]}>Nothing to buy. Your pantry is happy.</Text>
        </View>
      ) : null}
      {error ? <Text style={[Type.footnote, { color: Colors.low }]}>{error}</Text> : null}
    </Screen>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  kicker: { ...Type.label, textTransform: 'uppercase', letterSpacing: 0.3 },
  addCard: { backgroundColor: Colors.card, borderRadius: 22, padding: 16, gap: 10 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addInput: { flex: 1, height: 46, borderRadius: 12, backgroundColor: Colors.field, paddingHorizontal: 14, fontSize: 17, color: Colors.ink },
  addSubmit: { height: 46, paddingHorizontal: 18 },
  removed: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.card },
  rowTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58 },
  delete: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  message: { backgroundColor: Colors.plentyTint, borderRadius: 14, padding: 12 },
  messageText: { fontSize: 14, fontWeight: '600', color: Colors.plenty },
  suggest: { backgroundColor: Colors.suggestBg, borderRadius: Radius.card, paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  suggestHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  suggestTitle: { fontSize: 15, fontWeight: '700', color: Colors.suggestText },
  suggestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  link: { fontSize: 15, fontWeight: '600', color: Colors.brandText },
  addPill: { height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: Colors.card, justifyContent: 'center' },
  addPillText: { fontSize: 15, fontWeight: '600', color: Colors.brandText },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.hairline },
  check: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: Colors.chevron, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: Colors.brand, borderColor: Colors.brand },
  name: { flex: 1, fontSize: 17, fontWeight: '500', color: Colors.ink },
  nameDone: { color: Colors.inkTertiary, textDecorationLine: 'line-through' },
  plus: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, fontSize: 17, color: Colors.ink, height: 58 },
  empty: { alignItems: 'center', gap: 10, paddingTop: 12 },
}));
