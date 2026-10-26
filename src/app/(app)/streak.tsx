import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { MascotGuide } from '@/components/mascot-guide';
import { Screen } from '@/components/screen';
import { Radius } from '@/constants/theme';
import { addDays } from '@/lib/streak-math';
import { useStreak } from '@/lib/streak';
import { makeStyles, useTheme } from '@/providers/theme';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Duolingo-style streak: this week, this month, and your best run. */
export default function StreakSheet() {
  const { Type } = useTheme();
  const styles = useStyles();
  const { current, best, activeToday, days, today } = useStreak();
  const active = new Set(days);

  const message = activeToday
    ? current > 1
      ? `You're on fire! ${current} days in a row. See you tomorrow!`
      : 'Streak started! Update your pantry tomorrow to keep it going.'
    : current > 0
      ? `Update one thing today to keep your ${current}-day streak!`
      : 'Add, restock or tick off anything today to start a streak.';

  // Last 7 days, ending today.
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

  // This month as a grid starting on Sunday.
  const [y, m] = today.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => `${today.slice(0, 8)}${String(i + 1).padStart(2, '0')}`)];
  const monthCount = cells.filter((c) => c && active.has(c)).length;
  const monthName = first.toLocaleDateString('en-IN', { month: 'long' });

  return (
    <Screen sheet header={<View style={{ height: 22 }} />} footer={<Button title="Keep stocking" onPress={() => router.back()} />}>
      <MascotGuide stacked mood={activeToday ? 'excited' : current > 0 ? 'thinking' : 'happy'} fill={activeToday ? 0.95 : 0.45} message={message} />

      <View style={styles.hero}>
        <Text style={styles.big}>🔥 {current}</Text>
        <Text style={Type.callout}>{current === 1 ? 'day streak' : 'day streak'}</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.week}>
          {week.map((d) => {
            const on = active.has(d);
            const isToday = d === today;
            const [yy, mm, dd] = d.split('-').map(Number);
            return (
              <View key={d} style={styles.weekDay}>
                <Text style={[Type.footnote, isToday && { fontWeight: '700' }]}>{WEEKDAYS[new Date(yy, mm - 1, dd).getDay()]}</Text>
                <View style={[styles.dot, on && styles.dotOn, isToday && !on && styles.dotToday]}>
                  {on ? <Text style={styles.dotCheck}>✓</Text> : null}
                </View>
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={[Type.headline, { marginBottom: 10 }]}>{monthName}</Text>
        <View style={styles.grid}>
          {WEEKDAYS.map((w, i) => (
            <Text key={`h${i}`} style={[Type.footnote, styles.cell, { fontWeight: '600' }]}>
              {w}
            </Text>
          ))}
          {cells.map((c, i) =>
            c ? (
              <View key={c} style={styles.cell}>
                <View style={[styles.day, active.has(c) && styles.dayOn, c === today && styles.dayToday]}>
                  <Text style={[styles.dayText, active.has(c) && styles.dayTextOn]}>{Number(c.slice(8))}</Text>
                </View>
              </View>
            ) : (
              <View key={`e${i}`} style={styles.cell} />
            ),
          )}
        </View>
      </View>

      <View style={styles.stats}>
        <View style={[styles.card, styles.stat]}>
          <Text style={styles.statNumber}>{best}</Text>
          <Text style={Type.footnote}>Best streak</Text>
        </View>
        <View style={[styles.card, styles.stat]}>
          <Text style={styles.statNumber}>{monthCount}</Text>
          <Text style={Type.footnote}>Days in {monthName}</Text>
        </View>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((Colors, Type) => ({
  hero: { alignItems: 'center', marginTop: -6 },
  big: { ...Type.largeTitle, fontSize: 48, lineHeight: 56, color: Colors.soon },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, padding: 16 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { alignItems: 'center', gap: 6 },
  dot: { width: 34, height: 34, borderRadius: 17, backgroundColor: Colors.field, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: '#FF9F0A' },
  dotToday: { borderWidth: 2, borderColor: '#FF9F0A' },
  dotCheck: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4, textAlign: 'center' },
  day: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: '#FF9F0A' },
  dayToday: { borderWidth: 2, borderColor: Colors.brand },
  dayText: { fontSize: 14, color: Colors.ink },
  dayTextOn: { color: '#FFFFFF', fontWeight: '700' },
  stats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statNumber: { ...Type.title, fontSize: 28, lineHeight: 34 },
}));
