// Unit test for the usage-learning rule (no backend needed).
// Usage: node --no-warnings scripts/test-learning.mjs
import assert from 'node:assert/strict';

import { learnDailyUse, observedDailyUse } from '../src/lib/learning.ts';

const DAY = 86_400_000;
const now = Date.UTC(2026, 9, 25);
const ago = (days) => new Date(now - days * DAY).toISOString();
const step = (label) => console.log(`✓ ${label}`);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);

// 1 L milk, 2 people, finished after 2 days → 250 ml/person/day observed.
const milk = { quantity: 1000, stocked_at: ago(2), users_count: 2, daily_use: 200 };
close(observedDailyUse(milk, 0, now), 250);
step('Finished 1 L in 2 days for 2 people → observed 250 ml per person per day');

// Catalog guessed 200; first reading moves halfway → 225.
close(learnDailyUse(200, 250, 0), 225);
// Second reading of 250 moves 30% → 232.5.
close(learnDailyUse(225, 250, 1), 232.5);
step('First reading moves the guess halfway (200 → 225); later ones 30% (225 → 232.5)');

// "About half left" after 1 day on 1 L for 2 → 250 again.
close(observedDailyUse(milk, 500, now - DAY), 250);
step('"Half left" readings teach as well as "Finished"');

assert.equal(observedDailyUse({ ...milk, stocked_at: ago(0.2) }, 0, now), null);
assert.equal(observedDailyUse(milk, 1200, now), null);
step('No learning from readings within 12 hours, or when nothing was used');

// Predicted 2.5 days; "Finished" tapped on day 30 → no signal, keep the estimate.
assert.equal(observedDailyUse({ ...milk, stocked_at: ago(30) }, 0, now), null);
// Tapped within a day of the predicted run-out (day 3) → still learns.
close(observedDailyUse({ ...milk, stocked_at: ago(3) }, 0, now), 1000 / 3 / 2);
step('A "Finished" tapped weeks late is ignored; within a day of the prediction it still counts');

// Guests: "Almost out" after 1 day on 1 L (observed 450) is capped at 4× and only moves 30%.
close(learnDailyUse(200, 450, 1), 200 * 0.7 + 450 * 0.3);
close(learnDailyUse(200, 5000, 1), 200 * 0.7 + 800 * 0.3);
step('One unusual week only nudges the estimate; extreme readings are capped at 4×');

// Converges: five honest weeks at 300 from a 200 guess.
let rate = 200;
for (let i = 0; i < 5; i++) rate = learnDailyUse(rate, 300, i);
assert.ok(rate > 285 && rate < 300, `converged to ${rate}`);
step(`Five consistent readings of 300 bring a 200 guess to ${rate.toFixed(0)}`);

console.log('\nAll learning checks passed.');
