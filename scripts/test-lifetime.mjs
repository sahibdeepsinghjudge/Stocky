// Backend check for the free limit and unlock rules, against LOCAL Supabase.
// Usage: node --no-warnings --env-file=.env.local scripts/test-lifetime.mjs
import assert from 'node:assert/strict';

import { signUp, step } from './lib.mjs';

const aman = await signUp('Aman');
const { data: home } = await aman.sb.rpc('create_household', { p_name: "Aman's Home", p_people: 2 });
const priya = await signUp('Priya');
await priya.sb.rpc('join_household', { p_code: home.invite_code });

const item = (i) => ({ household_id: home.id, name: `Item ${i}`, unit: 'pcs', quantity: 5, capacity: 5, daily_use: 1, users_count: 1 });
const first15 = await aman.sb.from('pantry_items').insert(Array.from({ length: 15 }, (_, i) => item(i)));
assert.ifError(first15.error);
step('A free home can track 15 items');

const sixteenth = await priya.sb.from('pantry_items').insert(item(16));
assert.match(sixteenth.error?.message ?? '', /FREE_LIMIT/);
step('The 16th is refused by the database (FREE_LIMIT), whichever member adds it');

const restock = await aman.sb.from('pantry_items').update({ quantity: 10 }).eq('household_id', home.id).eq('name', 'Item 0').select();
assert.equal(restock.data.length, 1);
const list = await aman.sb.from('shopping_items').insert({ household_id: home.id, name: 'Item 99', unit: 'pcs', amount: 1 });
assert.ifError(list.error);
step('Restocking existing items and using the shopping list still work at the limit');

const selfUnlock = await priya.sb.from('households').update({ unlocked_at: new Date().toISOString() }).eq('id', home.id).select();
assert.ok(selfUnlock.error, 'members must not be able to unlock');
const rename = await priya.sb.from('households').update({ name: 'Sharma Home', low_alert_days: 3 }).eq('id', home.id).select('name');
assert.ifError(rename.error);
assert.equal(rename.data[0].name, 'Sharma Home');
step('A member cannot mark the home unlocked, but can still rename it and change settings');

// Subscriptions: an expired plan locks the limit again; an active one lifts it. (Writes use the
// service role in the real flow; here we check the database rule with SQL via the trigger.)
import { execSync } from 'node:child_process';
const db = (sql) => execSync(`docker exec $(docker ps -qf name=supabase_db) psql -U postgres -tAc "${sql.replace(/"/g, '\\"')}"`).toString().trim();
db(`update households set unlocked_at = now() - interval '40 days', unlocked_until = now() - interval '1 day' where id = '${home.id}'`);
const expired = await aman.sb.from('pantry_items').insert(item(17));
assert.match(expired.error?.message ?? '', /FREE_LIMIT/);
db(`update households set unlocked_until = now() + interval '30 days' where id = '${home.id}'`);
const active = await aman.sb.from('pantry_items').insert(item(18));
assert.ifError(active.error);
db(`update households set unlocked_until = null where id = '${home.id}'`);
const lifetime = await aman.sb.from('pantry_items').insert(item(19));
assert.ifError(lifetime.error);
step('Expired subscription → free limit again; active subscription or lifetime → unlimited');

console.log('\nAll lifetime checks passed.');
process.exit(0);
