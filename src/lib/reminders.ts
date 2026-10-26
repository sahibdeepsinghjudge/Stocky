// Decides WHICH reminders to send and WHEN. Pure (no Expo imports) so it can be unit-tested.
//
// Two kinds, each at most one notification per day so Stocky never nags:
//   low   — the evening an item enters "running low" (low_alert_days before it runs out)
//   check — the evening it's predicted to run out: "Is the milk finished?"
//           Answering that is what teaches the learning (see learning.ts).

export const REMINDER = {
  lowHour: 18, // 6 pm: time to plan tomorrow's shopping
  checkHour: 20, // 8 pm: after dinner, when people know what got used up
  horizonDays: 14, // keep well under iOS's 64 pending-notification limit
} as const;

type Item = { id: string; name: string; quantity: number; stocked_at: string; daily_use: number; users_count: number };

export type PlannedReminder = {
  kind: 'low' | 'check';
  date: Date;
  title: string;
  body: string;
  /** Route to open on tap. */
  route: string;
};

const DAY_MS = 86_400_000;

/** First moment at `hour`:00 local time at or after `t`. */
function atOrAfter(t: number, hour: number): Date {
  const d = new Date(t);
  d.setHours(hour, 0, 0, 0);
  if (d.getTime() < t) d.setDate(d.getDate() + 1);
  return d;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

function names(list: string[]): string {
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list[0]}, ${list[1]} and ${list.length - 2} more`;
}

export function planReminders(items: Item[], lowAlertDays: number, now = Date.now()): PlannedReminder[] {
  const horizon = now + REMINDER.horizonDays * DAY_MS;
  const low = new Map<string, { date: Date; items: Item[] }>();
  const check = new Map<string, { date: Date; items: Item[] }>();

  for (const item of items) {
    const perDay = item.daily_use * item.users_count;
    if (perDay <= 0) continue;
    const elapsed = (now - new Date(item.stocked_at).getTime()) / DAY_MS;
    const remaining = item.quantity - perDay * Math.max(0, elapsed);
    if (remaining <= 0) continue; // Already out: the in-app nudge handles it.
    const runOutAt = now + (remaining / perDay) * DAY_MS;

    const lowAt = runOutAt - lowAlertDays * DAY_MS;
    if (lowAt > now) {
      const date = atOrAfter(lowAt, REMINDER.lowHour);
      if (date.getTime() < runOutAt && date.getTime() <= horizon) {
        const slot = low.get(dayKey(date)) ?? { date, items: [] };
        slot.items.push(item);
        low.set(dayKey(date), slot);
      }
    }

    const checkAt = atOrAfter(runOutAt, REMINDER.checkHour);
    if (checkAt.getTime() <= horizon) {
      const slot = check.get(dayKey(checkAt)) ?? { date: checkAt, items: [] };
      slot.items.push(item);
      check.set(dayKey(checkAt), slot);
    }
  }

  const out: PlannedReminder[] = [];
  for (const { date, items: group } of low.values()) {
    const single = group.length === 1;
    out.push({
      kind: 'low',
      date,
      title: single ? `${group[0].name} is running low` : 'A few things are running low',
      body: single ? `About ${lowAlertDays} ${lowAlertDays === 1 ? 'day' : 'days'} left. Add it to your list?` : `${names(group.map((i) => i.name))}. Check your list before you shop.`,
      route: single ? `/item/${group[0].id}` : '/list',
    });
  }
  for (const { date, items: group } of check.values()) {
    const single = group.length === 1;
    const lower = group.map((i) => i.name.toLowerCase());
    out.push({
      kind: 'check',
      date,
      title: single ? `Is the ${lower[0]} finished?` : `Are the ${names(lower)} finished?`,
      body: 'Tap to tell Stocky. It learns how fast your home uses things.',
      route: single ? `/item/${group[0].id}` : '/',
    });
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}
