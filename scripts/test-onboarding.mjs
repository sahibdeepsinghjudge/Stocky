// Backend smoke test for signup + onboarding against LOCAL Supabase.
// Runs the same calls the app makes: email code → verify → name → create/join home.
// Usage: npx supabase start && node --env-file=.env.local scripts/test-onboarding.mjs
import assert from 'node:assert/strict';

import { signUp, step } from './lib.mjs';

const aman = await signUp('Aman');
step('Aman signs up with an email code (wrong code rejected) and sets his name');

const created = await aman.sb.rpc('create_household', { p_name: "Aman's Home", p_people: 4 });
assert.ifError(created.error);
const home = created.data;
assert.match(home.invite_code, /^[A-HJ-NP-Z2-9]{6}$/);
step(`Aman creates "${home.name}" for 4 people, code ${home.invite_code.slice(0, 3)}-${home.invite_code.slice(3)}`);

const again = await aman.sb.rpc('create_household', { p_name: 'Second', p_people: 2 });
assert.ok(again.error, 'Cannot own two homes in V1');
step('Aman cannot create a second home');

const priya = await signUp('Priya');
const badJoin = await priya.sb.rpc('join_household', { p_code: 'ZZZZZZ' });
assert.match(badJoin.error?.message ?? '', /no home/i);
const typed = `${home.invite_code.slice(0, 3).toLowerCase()}-${home.invite_code.slice(3)}`;
const joined = await priya.sb.rpc('join_household', { p_code: typed });
assert.ifError(joined.error);
assert.equal(joined.data.id, home.id);
step('Priya rejects a wrong code, then joins with the code typed lowercase with a dash');

const members = await priya.sb.from('household_members').select('role, profiles(display_name)').eq('household_id', home.id);
assert.ifError(members.error);
assert.deepEqual(members.data.map((m) => m.profiles.display_name).sort(), ['Aman', 'Priya']);
step('Priya sees both family members and their names');

const stranger = await signUp('Stranger');
const peek = await stranger.sb.from('households').select('id').eq('id', home.id);
const peekMembers = await stranger.sb.from('household_members').select('user_id').eq('household_id', home.id);
const peekProfile = await stranger.sb.from('profiles').select('id').eq('id', aman.uid);
assert.equal(peek.data.length + peekMembers.data.length + peekProfile.data.length, 0);
const hijack = await stranger.sb.from('profiles').update({ display_name: 'Hacked' }).eq('id', aman.uid).select();
assert.equal(hijack.data?.length ?? 0, 0);
step("A stranger can't see the home, its members, or edit Aman's profile (RLS)");

const done = await priya.sb.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', priya.uid);
assert.ifError(done.error);
step('Priya finishes onboarding');

console.log('\nAll onboarding checks passed.');
