// Fills a LOCAL test home with items at different stock levels, so the Pantry screen has something to show.
// Usage (after signing up in the app):
//   SUPABASE_SECRET_KEY=$(npx supabase status -o env | grep ^SECRET_KEY= | cut -d'"' -f2) \
//   node --env-file=.env.local scripts/seed-pantry.mjs you@example.com
import { createClient } from '@supabase/supabase-js';

const email = process.argv[2];
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!email || !secret || !/\/\/(127\.0\.0\.1|localhost|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url)) {
  console.error('Usage: SUPABASE_SECRET_KEY=... node --env-file=.env.local scripts/seed-pantry.mjs <email>  (local only)');
  process.exit(1);
}

const admin = createClient(url, secret, { auth: { persistSession: false } });
const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
const user = users.users.find((u) => u.email === email.toLowerCase());
if (!user) {
  const real = users.users.filter((u) => !u.email?.endsWith('@stocky.test')).map((u) => u.email);
  throw new Error(`No user ${email}. Signed-up emails: ${real.join(', ') || 'none yet. Sign up in the app first.'}`);
}
const { data: member } = await admin.from('household_members').select('household_id').eq('user_id', user.id).single();
if (!member) throw new Error('That user has no home yet. Finish onboarding first.');

const { data: catalog } = await admin.from('catalog_items').select('*');
const byId = Object.fromEntries(catalog.map((c) => [c.id, c]));
const DAY = 86_400_000;

// [catalog id, pack bought, users, days ago bought]
const plan = [
  ['milk', 1000, 2, 2.2],
  ['eggs', 12, 4, 3.5],
  ['atta', 5000, 4, 11],
  ['tomato', 1000, 4, 1.5],
  ['onion', 2000, 4, 2],
  ['mustard-oil', 1000, 4, 4],
  ['toor-dal', 1000, 4, 2],
  ['tea', 250, 3, 3],
  ['rice', 5000, 4, 3],
  ['detergent', 1000, 4, 20],
];

const rows = plan.map(([id, quantity, users, daysAgo]) => {
  const c = byId[id];
  return {
    household_id: member.household_id,
    catalog_id: id,
    name: c.name,
    emoji: c.emoji,
    unit: c.unit,
    count_noun: c.count_noun,
    quantity,
    daily_use: c.daily_use,
    users_count: users,
    stocked_at: new Date(Date.now() - daysAgo * DAY).toISOString(),
    created_by: user.id,
  };
});

const { error } = await admin.from('pantry_items').upsert(rows, { onConflict: 'household_id,catalog_id' });
if (error) throw error;
console.log(`Seeded ${rows.length} items into ${email}'s home.`);
