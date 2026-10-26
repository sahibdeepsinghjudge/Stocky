// Unit test for streak arithmetic (no backend needed).
// Usage: node --no-warnings scripts/test-streak.mjs
import assert from 'node:assert/strict';

import { addDays, computeStreak } from '../src/lib/streak-math.ts';

const step = (label) => console.log(`✓ ${label}`);
const today = '2026-10-25';
const back = (n) => addDays(today, -n);

assert.deepEqual(computeStreak([], today), { current: 0, best: 0, activeToday: false });
step('No activity → no streak');

assert.deepEqual(computeStreak([today, back(1), back(2)], today), { current: 3, best: 3, activeToday: true });
step('Today and the two days before → 3-day streak');

assert.deepEqual(computeStreak([back(1), back(2), back(3)], today), { current: 3, best: 3, activeToday: false });
step("Not done today yet → yesterday's 3-day streak is still alive (until midnight)");

assert.equal(computeStreak([back(2), back(3)], today).current, 0);
step('Missed yesterday → streak resets');

const s = computeStreak([today, back(5), back(6), back(7), back(8), back(9)], today);
assert.equal(s.current, 1);
assert.equal(s.best, 5);
step('Best streak remembers an older 5-day run');

assert.equal(addDays('2026-02-28', 1), '2026-03-01');
assert.equal(addDays('2027-01-01', -1), '2026-12-31');
assert.equal(computeStreak(['2026-12-31', '2027-01-01'], '2027-01-01').current, 2);
step('Month and year boundaries are handled');

console.log('\nAll streak checks passed.');
