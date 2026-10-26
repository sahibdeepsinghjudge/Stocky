// LOCAL ONLY: unlock (or re-lock) a test home without a store purchase, to try the paid state.
// Usage:
//   SUPABASE_SECRET_KEY=$(npx supabase status -o env | grep ^SECRET_KEY= | cut -d'"' -f2) \
//   node --env-file=.env.local scripts/unlock-home.mjs you@example.com [--lock]
import { createClient } from '@supabase/supabase-js';

const [email, flag] = process.argv.slice(2);
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!email || !secret || !/\/\/(127\.0\.0\.1|localhost|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url)) {
  console.error('Usage: SUPABASE_SECRET_KEY=... node --env-file=.env.local scripts/unlock-home.mjs <email> [--lock]  (local only)');
  process.exit(1);
}

const admin = createClient(url, secret, { auth: { persistSession: false } });
const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
const user = users.users.find((u) => u.email === email.toLowerCase());
if (!user) throw new Error(`No user ${email}`);
const { data: member } = await admin.from('household_members').select('household_id').eq('user_id', user.id).single();
if (!member) throw new Error('That user has no home yet.');

const lock = flag === '--lock';
const { error } = await admin
  .from('households')
  .update(lock ? { unlocked_at: null, unlocked_by: null } : { unlocked_at: new Date().toISOString(), unlocked_by: user.id })
  .eq('id', member.household_id);
if (error) throw error;
console.log(`${lock ? 'Locked' : 'Unlocked'} ${email}'s home. Reopen the app to see it.`);
