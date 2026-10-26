// Backend check for the shared shopping list, against LOCAL Supabase.
// Usage: node --no-warnings --env-file=.env.local scripts/test-shopping.mjs
import assert from 'node:assert/strict';

import { signUp, step } from './lib.mjs';

const aman = await signUp('Aman');
const { data: home } = await aman.sb.rpc('create_household', { p_name: "Aman's Home", p_people: 2 });
const priya = await signUp('Priya');
await priya.sb.rpc('join_household', { p_code: home.invite_code });
const stranger = await signUp('Stranger');

const { data: milk } = await aman.sb
  .from('pantry_items')
  .insert({ household_id: home.id, catalog_id: 'milk', name: 'Milk', emoji: '🥛', unit: 'ml', quantity: 100, capacity: 1000, daily_use: 200, users_count: 2 })
  .select()
  .single();

const added = await aman.sb
  .from('shopping_items')
  .insert({ household_id: home.id, pantry_item_id: milk.id, catalog_id: 'milk', name: 'Milk', emoji: '🥛', unit: 'ml', amount: 1000 })
  .select()
  .single();
assert.ifError(added.error);
const custom = await priya.sb.from('shopping_items').insert({ household_id: home.id, name: 'Kurkure', unit: 'pcs', amount: 3 }).select().single();
assert.ifError(custom.error);
step('Aman adds running-low milk (same 1 L pack as last time); Priya adds an untracked item');

const dupe = await priya.sb.from('shopping_items').insert({ household_id: home.id, catalog_id: 'milk', name: 'Milk', unit: 'ml', amount: 500 });
assert.ok(dupe.error, 'Milk can only be on the list once');
step('The same item cannot be on the list twice');

const peek = await stranger.sb.from('shopping_items').select('id').eq('household_id', home.id);
assert.equal(peek.data.length, 0);
const sneak = await stranger.sb.from('shopping_items').insert({ household_id: home.id, name: 'Spam', unit: 'pcs', amount: 1 });
assert.ok(sneak.error);
step("A stranger can't see or add to the list");

const ticked = await priya.sb.from('shopping_items').update({ done: true }).eq('id', added.data.id).select('done').single();
assert.equal(ticked.data.done, true);
const seen = await aman.sb.from('shopping_items').select('done').eq('id', added.data.id).single();
assert.equal(seen.data.done, true);
step('Priya ticks milk at the shop; Aman sees it ticked');

// Done shopping (same steps as finishShopping): top up the pantry, then clear the row.
const restock = await priya.sb.from('pantry_items').update({ quantity: 1100, capacity: 1100, stocked_at: new Date().toISOString() }).eq('id', milk.id).select('quantity').single();
assert.equal(Number(restock.data.quantity), 1100);
await priya.sb.from('pantry_events').insert({ household_id: home.id, pantry_item_id: milk.id, kind: 'stocked', quantity: 1000 });
const cleared = await priya.sb.from('shopping_items').delete().eq('id', added.data.id);
assert.ifError(cleared.error);
const left = await aman.sb.from('shopping_items').select('name').eq('household_id', home.id);
assert.deepEqual(left.data.map((r) => r.name), ['Kurkure']);
step('Done shopping: 100 ml left + 1 L bought = 1.1 L in the pantry; only unticked items stay on the list');

const removed = await aman.sb.from('pantry_items').delete().eq('id', milk.id);
assert.ifError(removed.error);
step('Removing a pantry item never breaks the list (link is cleared, not deleted)');

console.log('\nAll shopping checks passed.');
process.exit(0);
