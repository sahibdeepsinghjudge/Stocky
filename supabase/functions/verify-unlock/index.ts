// Unlocks the caller's home, but only after RevenueCat confirms they own an active entitlement.
// Lifetime → unlocked for good; monthly/yearly → unlocked until the subscription's expiry
// (the revenuecat-webhook function keeps that date current on renewals and cancellations).
// One plan per family: if another member already pays for this home, nothing is changed.
//
// Secrets: REVENUECAT_SECRET_KEY, optional REVENUECAT_ENTITLEMENT (default "stocky_pro"; if your
// project uses a different identifier, any active entitlement is accepted).
import { createClient } from 'jsr:@supabase/supabase-js@2';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Entitlement = { expires_date: string | null };

Deno.serve(async (req) => {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json(401, { error: 'Not signed in' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
  const {
    data: { user },
  } = await asUser.auth.getUser();
  if (!user) return json(401, { error: 'Not signed in' });

  const secret = Deno.env.get('REVENUECAT_SECRET_KEY');
  if (!secret) return json(500, { error: 'Purchases are not set up on the server yet (REVENUECAT_SECRET_KEY missing)' });

  // The app logs in to RevenueCat with the Supabase user id, so that's who owns the purchase.
  const rc = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(user.id)}`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  if (!rc.ok) return json(502, { error: `Could not reach RevenueCat (${rc.status}). Try again.` });
  const entitlements: Record<string, Entitlement> = (await rc.json()).subscriber?.entitlements ?? {};
  const isActive = (e?: Entitlement) => !!e && (!e.expires_date || new Date(e.expires_date).getTime() > Date.now());
  const wanted = Deno.env.get('REVENUECAT_ENTITLEMENT') ?? 'stocky_pro';
  const ent = isActive(entitlements[wanted]) ? entitlements[wanted] : Object.values(entitlements).find(isActive);
  if (!ent) return json(402, { unlocked: false, error: 'No active purchase found for this account' });
  const until = ent.expires_date ?? null; // null = lifetime

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: member } = await admin.from('household_members').select('household_id').eq('user_id', user.id).maybeSingle();
  if (!member) return json(409, { error: 'Join or create a home first' });

  const { data: home } = await admin.from('households').select('id, unlocked_at, unlocked_until, unlocked_by').eq('id', member.household_id).single();
  const homeActive = !!home?.unlocked_at && (!home.unlocked_until || new Date(home.unlocked_until).getTime() > Date.now());
  // Already unlocked for life: nothing a purchase can add.
  if (homeActive && !home!.unlocked_until) return json(200, { unlocked: true });
  // One plan per family: someone else's active plan stays in charge of this home.
  if (homeActive && home!.unlocked_by && home!.unlocked_by !== user.id) return json(200, { unlocked: true, paidByOther: true });

  // One purchase unlocks one home: refuse if this buyer already unlocked a different one.
  const { data: other } = await admin.from('households').select('id').eq('unlocked_by', user.id).neq('id', member.household_id).maybeSingle();
  if (other) return json(409, { error: 'This purchase already unlocked another home' });

  const { error } = await admin
    .from('households')
    .update({ unlocked_at: home?.unlocked_at ?? new Date().toISOString(), unlocked_by: user.id, unlocked_until: until })
    .eq('id', member.household_id);
  if (error) return json(500, { error: 'Could not unlock. Try again.' });
  return json(200, { unlocked: true, until });
});
