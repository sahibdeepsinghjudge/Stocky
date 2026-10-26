// Backend check for leaving a home and deleting an account, against LOCAL Supabase.
// Usage: node --no-warnings --env-file=.env.local scripts/test-account.mjs
import assert from 'node:assert/strict';

import { signUp, step } from './lib.mjs';

const aman = await signUp('Aman');
const { data: home } = await aman.sb.rpc('create_household', { p_name: "Aman's Home", p_people: 3 });
await aman.sb.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', aman.uid);
const priya = await signUp('Priya');
await priya.sb.rpc('join_household', { p_code: home.invite_code });
const riya = await signUp('Riya');
await riya.sb.rpc('join_household', { p_code: home.invite_code });

await aman.sb.from('pantry_items').insert({ household_id: home.id, name: 'Rice', unit: 'g', quantity: 5000, capacity: 5000, daily_use: 75, users_count: 3 });

const renamed = await priya.sb.from('households').update({ name: 'Sharma Home', people_count: 4 }).eq('id', home.id).select('name, people_count').single();
assert.equal(renamed.data.name, 'Sharma Home');
const myName = await priya.sb.from('profiles').update({ display_name: 'Priya S' }).eq('id', priya.uid).select('display_name').single();
assert.equal(myName.data.display_name, 'Priya S');
step('Members can edit their own name, the home name and people count');

const berry = await priya.sb.from('profiles').update({ mascot: 'berry' }).eq('id', priya.uid).select('mascot').single();
assert.equal(berry.data.mascot, 'berry');
const bogus = await priya.sb.from('profiles').update({ mascot: 'rainbow' }).eq('id', priya.uid);
assert.ok(bogus.error, 'unknown Stocky variants are refused');
const seenByAman = await aman.sb.from('household_members').select('profiles(mascot)').eq('user_id', priya.uid).single();
assert.equal(seenByAman.data.profiles.mascot, 'berry');
step("Priya picks the Berry Stocky; Aman sees it next to her name; made-up variants are refused");

const today = new Date().toISOString().slice(0, 10);
const day1 = await aman.sb.from('activity_days').upsert({ day: today }, { onConflict: 'user_id,day', ignoreDuplicates: true });
const day2 = await aman.sb.from('activity_days').upsert({ day: today }, { onConflict: 'user_id,day', ignoreDuplicates: true });
assert.ifError(day1.error);
assert.ifError(day2.error);
const mine = await aman.sb.from('activity_days').select('day');
const peek = await priya.sb.from('activity_days').select('day').eq('user_id', aman.uid);
assert.equal(mine.data.length, 1);
assert.equal(peek.data.length, 0);
step('Streak days: recording today twice keeps one row, and nobody else can see your days');

const left = await aman.sb.rpc('leave_household');
assert.ifError(left.error);
const after = await priya.sb.from('households').select('owner_id').eq('id', home.id).single();
assert.equal(after.data.owner_id, priya.uid);
const role = await priya.sb.from('household_members').select('role').eq('user_id', priya.uid).single();
assert.equal(role.data.role, 'owner');
const amanProfile = await aman.sb.from('profiles').select('onboarded_at').eq('id', aman.uid).single();
assert.equal(amanProfile.data.onboarded_at, null);
const stillThere = await priya.sb.from('pantry_items').select('name').eq('household_id', home.id);
assert.equal(stillThere.data.length, 1);
step('Owner Aman leaves: Priya (next to join) becomes owner, the pantry stays, Aman goes back to onboarding');

const deleted = await riya.sb.rpc('delete_my_account');
assert.ifError(deleted.error);
const members = await priya.sb.from('household_members').select('user_id').eq('household_id', home.id);
assert.deepEqual(members.data.map((m) => m.user_id), [priya.uid]);
const relogin = await riya.sb.from('profiles').select('id').eq('id', riya.uid);
assert.equal(relogin.data?.length ?? 0, 0);
step('Riya deletes her account: she is gone everywhere, the home carries on for Priya');

const last = await priya.sb.rpc('delete_my_account');
assert.ifError(last.error);
const gone = await aman.sb.rpc('join_household', { p_code: home.invite_code });
assert.match(gone.error?.message ?? '', /no home/i);
step('The last member deletes their account: the home and its pantry are deleted too');

console.log('\nAll account checks passed.');
process.exit(0);
