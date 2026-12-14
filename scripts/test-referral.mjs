// Backend check for friend referrals ("give 5, get 5") and invite link previews, against LOCAL Supabase.
// Usage: node --no-warnings --env-file=.env.local scripts/test-referral.mjs
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';

import { client, signUp, step } from './lib.mjs';

const db = (sql) => execSync(`docker exec $(docker ps -qf name=supabase_db) psql -U postgres -tAc "${sql.replace(/"/g, '\\"')}"`).toString().trim();

const aman = await signUp('Aman');
const { data: home } = await aman.sb.rpc('create_household', { p_name: "Aman's Home", p_people: 3 });
assert.match(home.referral_code, /^[A-HJ-NP-Z2-9]{6}$/);
assert.notEqual(home.referral_code, home.invite_code);
assert.equal(home.bonus_items, 0);
step('A new home gets its own referral code, separate from the invite code');

const anon = client();
const family = await anon.rpc('invite_preview', { p_code: home.invite_code.toLowerCase() });
assert.ifError(family.error);
assert.deepEqual(family.data, [{ kind: 'family', home_name: "Aman's Home", members: 1 }]);
const ref = await anon.rpc('invite_preview', { p_code: `${home.referral_code.slice(0, 3)}-${home.referral_code.slice(3)}` });
assert.deepEqual(ref.data, [{ kind: 'referral', home_name: "Aman's Home", members: 1 }]);
const none = await anon.rpc('invite_preview', { p_code: 'ZZZZZZ' });
assert.deepEqual(none.data, []);
step('Signed-out link previews show the home name for a valid code, nothing otherwise');

const joinByReferral = await (await signUp('Mallory')).sb.rpc('join_household', { p_code: home.referral_code });
assert.match(joinByReferral.error?.message ?? '', /No home found/);
step('A referral code can never be used to join the home');

const priya = await signUp('Priya');
await priya.sb.rpc('create_household', { p_name: "Priya's Home", p_people: 2 });
const claimed = await priya.sb.rpc('claim_referral', { p_code: home.referral_code });
assert.ifError(claimed.error);
assert.equal(claimed.data, "Aman's Home");
const priyaHome = await priya.sb.from('households').select('bonus_items, referred_by').single();
assert.equal(priyaHome.data.bonus_items, 5);
const amanHome = await aman.sb.from('households').select('bonus_items').single();
assert.equal(amanHome.data.bonus_items, 5);
const count = await aman.sb.rpc('referral_count');
assert.equal(count.data, 1);
step('Claiming a referral gives both homes 5 extra items and counts for the referrer');

const twice = await priya.sb.rpc('claim_referral', { p_code: home.referral_code });
assert.match(twice.error?.message ?? '', /already used/);
const own = await aman.sb.rpc('claim_referral', { p_code: home.referral_code });
assert.match(own.error?.message ?? '', /own home/);
step('A home claims one referral only, and never its own');

const ravi = await signUp('Ravi');
await ravi.sb.rpc('join_household', { p_code: home.invite_code });
const memberClaim = await ravi.sb.rpc('claim_referral', { p_code: 'ABCDEF' });
assert.match(memberClaim.error?.message ?? '', /set up the home/);
const selfBonus = await aman.sb.from('households').update({ bonus_items: 99 }).eq('id', home.id).select();
assert.ok(selfBonus.error, 'members must not be able to write bonus_items');
step('Only the owner of a new home can claim, and nobody can write the bonus directly');

const old = await signUp('Old');
const { data: oldHome } = await old.sb.rpc('create_household', { p_name: 'Old Home', p_people: 2 });
db(`update households set created_at = now() - interval '30 days' where id = '${oldHome.id}'`);
const late = await old.sb.rpc('claim_referral', { p_code: home.referral_code });
assert.match(late.error?.message ?? '', /new homes/);
step('Homes older than 14 days cannot claim a referral');

// The referrer's bonus stops at 25 (5 friends).
for (let i = 0; i < 6; i++) {
  const friend = await signUp(`Friend${i}`);
  await friend.sb.rpc('create_household', { p_name: `Friend ${i}`, p_people: 2 });
  const r = await friend.sb.rpc('claim_referral', { p_code: home.referral_code });
  assert.ifError(r.error);
}
const capped = await aman.sb.from('households').select('bonus_items').single();
assert.equal(capped.data.bonus_items, 25);
assert.equal((await aman.sb.rpc('referral_count')).data, 7);
step("The referrer's bonus stops at 25 items, while friends still get theirs");

// The free limit is 15 + bonus.
const item = (i) => ({ household_id: home.id, name: `Item ${i}`, unit: 'pcs', quantity: 5, capacity: 5, daily_use: 1, users_count: 1 });
const forty = await aman.sb.from('pantry_items').insert(Array.from({ length: 40 }, (_, i) => item(i)));
assert.ifError(forty.error);
const extra = await aman.sb.from('pantry_items').insert(item(41));
assert.match(extra.error?.message ?? '', /FREE_LIMIT/);
step('A home with 25 bonus items can track 40 items free; the 41st is refused');

console.log('\nAll referral checks passed.');
process.exit(0);
