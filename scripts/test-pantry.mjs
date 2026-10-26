// Backend check for the shared catalog and a home's pantry (RLS + live sync), against LOCAL Supabase.
// Usage: node --env-file=.env.local scripts/test-pantry.mjs
import assert from 'node:assert/strict';

import { signUp, step } from './lib.mjs';

const aman = await signUp('Aman');
const { data: home } = await aman.sb.rpc('create_household', { p_name: "Aman's Home", p_people: 2 });
const priya = await signUp('Priya');
await priya.sb.rpc('join_household', { p_code: home.invite_code });
const stranger = await signUp('Stranger');

const catalog = await stranger.sb.from('catalog_items').select('id, daily_use').eq('active', true);
assert.ifError(catalog.error);
assert.ok(catalog.data.length >= 60);
const delta = await stranger.sb.from('catalog_items').select('id').gt('updated_at', new Date().toISOString());
assert.equal(delta.data.length, 0);
const tamper = await stranger.sb.from('catalog_items').update({ daily_use: 1 }).eq('id', 'milk').select();
assert.equal(tamper.data?.length ?? 0, 0);
step(`Everyone reads the same ${catalog.data.length}-item catalog, delta sync works, nobody can edit it`);

// Priya listens for live changes before Aman adds anything.
const events = [];
const channel = priya.sb
  .channel(`pantry:${home.id}`)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'pantry_items', filter: `household_id=eq.${home.id}` }, (p) => events.push(p.eventType));
await new Promise((resolve, reject) => channel.subscribe((s) => (s === 'SUBSCRIBED' ? resolve() : s === 'CHANNEL_ERROR' && reject(new Error(s)))));
// Realtime needs a moment after SUBSCRIBED before row changes start flowing.
await new Promise((r) => setTimeout(r, 2000));

const milk = catalog.data.find((c) => c.id === 'milk');
const added = await aman.sb
  .from('pantry_items')
  .insert({ household_id: home.id, catalog_id: 'milk', name: 'Milk', emoji: '🥛', unit: 'ml', quantity: 1000, capacity: 1000, daily_use: milk.daily_use, users_count: 2 })
  .select()
  .single();
assert.ifError(added.error);
step('Aman adds 1 L of milk for 2 people');

const dupe = await aman.sb.from('pantry_items').insert({ household_id: home.id, catalog_id: 'milk', name: 'Milk', unit: 'ml', quantity: 500, daily_use: 200 });
assert.ok(dupe.error, 'One row per catalog item per home');
step('A second "Milk" row is refused (restock updates the existing one)');

const seen = await priya.sb.from('pantry_items').select('id, quantity').eq('household_id', home.id);
assert.equal(seen.data.length, 1);
const hidden = await stranger.sb.from('pantry_items').select('id').eq('household_id', home.id);
assert.equal(hidden.data.length, 0);
const sneak = await stranger.sb.from('pantry_items').insert({ household_id: home.id, name: 'Spam', unit: 'pcs', quantity: 1, daily_use: 1 });
assert.ok(sneak.error);
step("Priya sees it; a stranger can't read or add to their pantry");

const restock = await priya.sb.from('pantry_items').update({ quantity: 2000, capacity: 2000, stocked_at: new Date().toISOString() }).eq('id', added.data.id);
assert.ifError(restock.error);
await priya.sb.from('pantry_events').insert({ household_id: home.id, pantry_item_id: added.data.id, kind: 'stocked', quantity: 2000 });
const history = await aman.sb.from('pantry_events').select('kind').eq('pantry_item_id', added.data.id);
assert.deepEqual(history.data.map((e) => e.kind), ['stocked']);
step('Priya restocks to 2 L and the history records it');

for (let i = 0; i < 40 && events.length < 2; i++) await new Promise((r) => setTimeout(r, 200));
assert.deepEqual(events.slice(0, 2), ['INSERT', 'UPDATE']);
await priya.sb.removeChannel(channel);
step("Priya's phone got both changes live (insert + update)");

const learned = await priya.sb
  .from('pantry_items')
  .update({ quantity: 0, daily_use: 225, learned_count: 1, stocked_at: new Date().toISOString() })
  .eq('id', added.data.id)
  .select('daily_use, learned_count, capacity')
  .single();
assert.ifError(learned.error);
assert.equal(Number(learned.data.capacity), 2000, 'Level fixes keep capacity for the meter');
const finished = await priya.sb
  .from('pantry_events')
  .insert({ household_id: home.id, pantry_item_id: added.data.id, kind: 'finished', quantity: 0, observed_daily_use: 250 });
assert.ifError(finished.error);
step('Marking Finished saves the learned rate, keeps capacity, and logs the observation');

const alert = await priya.sb.from('households').update({ low_alert_days: 3 }).eq('id', home.id).select('low_alert_days').single();
assert.equal(alert.data?.low_alert_days, 3);
const strangerAlert = await stranger.sb.from('households').update({ low_alert_days: 1 }).eq('id', home.id).select();
assert.equal(strangerAlert.data?.length ?? 0, 0);
step('Any member can change the running-low threshold; a stranger cannot');

// Same maths as src/lib/stock.ts: 2000 ml, 200 ml/person/day, 2 people → 5 days.
const perDay = milk.daily_use * 2;
assert.equal(Math.floor(2000 / perDay), 5);
step('Estimate check: 2 L for 2 people at 200 ml/day lasts 5 days');

console.log('\nAll pantry checks passed.');
process.exit(0); // open realtime sockets would keep node alive
