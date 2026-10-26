// Unit test for the reminder planner (no backend needed).
// Usage: node --no-warnings scripts/test-reminders.mjs
import assert from 'node:assert/strict';

import { planReminders } from '../src/lib/reminders.ts';

const DAY = 86_400_000;
const step = (label) => console.log(`✓ ${label}`);
// Sunday 25 Oct 2026, 10:00 local time.
const now = new Date(2026, 9, 25, 10, 0, 0).getTime();
const item = (id, name, daysLeft, extra = {}) => ({ id, name, quantity: daysLeft * 400, stocked_at: new Date(now).toISOString(), daily_use: 200, users_count: 2, ...extra });

// Milk runs out in 3.5 days (Wed night). With a 2-day alert it turns "low" Mon 22:00 → reminder Tue 18:00.
let plan = planReminders([item('m', 'Milk', 3.5)], 2, now);
const low = plan.find((r) => r.kind === 'low');
assert.equal(low.date.getDay(), 2);
assert.equal(low.date.getHours(), 18);
assert.equal(low.title, 'Milk is running low');
assert.equal(low.route, '/item/m');
step('Milk running out Wednesday night → "Milk is running low" Tuesday 6 pm');

const check = plan.find((r) => r.kind === 'check');
assert.equal(check.date.getDay(), 4); // runs out Wed 22:00 → next 8 pm is Thursday
assert.equal(check.title, 'Is the milk finished?');
step('…and "Is the milk finished?" the first 8 pm after its predicted run-out');

plan = planReminders([item('m', 'Milk', 3.5), item('e', 'Eggs', 3.6), item('a', 'Atta', 3.4)], 2, now);
const lows = plan.filter((r) => r.kind === 'low');
assert.equal(lows.length, 1);
assert.equal(lows[0].body, 'Milk, Eggs and 1 more. Check your list before you shop.');
assert.equal(lows[0].route, '/list');
step('Three items low on the same day → one grouped notification, not three');

plan = planReminders([item('x', 'Rice', 1)], 2, now);
assert.equal(plan.filter((r) => r.kind === 'low').length, 0);
step('Already inside the alert window → no "running low" ping (the app already shows it)');

plan = planReminders([item('o', 'Oil', -1)], 2, now);
assert.equal(plan.length, 0);
plan = planReminders([item('r', 'Rice', 40)], 2, now);
assert.equal(plan.length, 0);
step('Nothing for items already out, or more than 14 days away');

const many = Array.from({ length: 60 }, (_, i) => item(`i${i}`, `Item ${i}`, 2.5 + (i % 12)));
plan = planReminders(many, 2, now);
assert.ok(plan.length <= 28, `${plan.length} reminders`);
step(`60 items → ${plan.length} notifications at most (one of each kind per day)`);

console.log('\nAll reminder checks passed.');
