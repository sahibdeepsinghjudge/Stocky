import { router } from 'expo-router';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { categoryTint } from '@/components/item-icon';
import { Meter } from '@/components/meter';
import { PressableScale } from '@/components/pressable-scale';
import { Motion } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import type { Shelf } from '@/lib/pantry-rows';
import { makeStyles, useTheme } from '@/providers/theme';

/**
 * The pantry as shelves: one folder per aisle (Dairy, Staples, Spices…), two to a row. Each folder
 * peeks at what's inside (up to four items, like a phone's app folder), says how full that shelf is,
 * and flags anything running low. Tap one to open it.
 */
export function ShelfGrid({ shelves }: { shelves: Shelf[] }) {
  const styles = useStyles();
  return (
    <Animated.View layout={Motion.layout} style={styles.grid}>
      {shelves.map((shelf) => (
        <ShelfTile key={shelf.key} shelf={shelf} />
      ))}
      {/* Keeps a lone last folder at half width instead of stretching across. */}
      {shelves.length % 2 ? <View style={styles.spacer} /> : null}
    </Animated.View>
  );
}

function ShelfTile({ shelf }: { shelf: Shelf }) {
  const { Colors, Type, scheme } = useTheme();
  const styles = useStyles();
  const peek = shelf.rows.slice(0, 4);
  const tint = categoryTint(shelf.key, scheme) ?? Colors.brandTint;
  const count = shelf.rows.length;

  return (
    <PressableScale
      pressedScale={0.96}
      onPress={() => {
        haptic.tap();
        router.push({ pathname: '/shelf/[id]', params: { id: shelf.key } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${shelf.label}, ${count} ${count === 1 ? 'item' : 'items'}${shelf.lowCount ? `, ${shelf.lowCount} running low` : ''}. Open shelf`}
      style={styles.tile}>
      <View style={[styles.folder, { backgroundColor: tint }]}>
        {[0, 1, 2, 3].map((i) => {
          const r = peek[i];
          return (
            <View key={i} style={[styles.peek, { backgroundColor: scheme === 'dark' ? `rgba(255,255,255,${r ? 0.1 : 0.04})` : `rgba(255,255,255,${r ? 0.75 : 0.3})` }]}>
              {r ? <Text style={styles.peekEmoji}>{r.item.emoji ?? r.item.name.trim().charAt(0).toUpperCase()}</Text> : null}
            </View>
          );
        })}
        {shelf.lowCount ? (
          <View style={styles.lowBadge}>
            <Text style={styles.lowText}>{shelf.lowCount} low</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.titleRow}>
        <Text style={styles.emoji}>{shelf.emoji}</Text>
        <Text style={[Type.headline, { flex: 1 }]} numberOfLines={1}>
          {shelf.label}
        </Text>
      </View>
      <View style={styles.meta}>
        <Text style={Type.footnote}>
          {count} {count === 1 ? 'item' : 'items'}
        </Text>
        <Meter fraction={shelf.fill} color={shelf.lowCount ? Colors.soon : Colors.plenty} />
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles((Colors) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  spacer: { flexBasis: '40%', flexGrow: 1 },
  tile: { flexBasis: '40%', flexGrow: 1, backgroundColor: Colors.card, borderRadius: Radius.card, padding: 12, gap: 10 },
  folder: { aspectRatio: 1.35, borderRadius: 16, padding: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  peek: {
    flexBasis: '45%',
    flexGrow: 1,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  peekEmoji: { fontSize: 22, fontWeight: '800', color: Colors.brandText },
  lowBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    height: 22,
    paddingHorizontal: 8,
    borderRadius: 11,
    backgroundColor: '#FFB020',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.card,
  },
  lowText: { fontSize: 11, fontWeight: '800', color: '#1C1C1E' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  emoji: { fontSize: 16 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2 },
}));
