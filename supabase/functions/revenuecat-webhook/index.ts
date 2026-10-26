// RevenueCat → Supabase: keeps a home's unlocked_until in step with the buyer's subscription
// (renewals, cancellations, expiry, upgrades), even when the app isn't open.
//
// RevenueCat dashboard → Integrations → Webhooks: URL = <project>/functions/v1/revenuecat-webhook,
// Authorization header = "Bearer <REVENUECAT_WEBHOOK_SECRET>". Deploy with --no-verify-jwt.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const ok = (body: unknown = { ok: true }) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const expected = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');
  if (!expected || req.headers.get('Authorization') !== `Bearer ${expected}`) return new Response('Unauthorized', { status: 401 });

  const event = (await req.json()).event as {
    type: string;
    app_user_id: string;
    entitlement_ids?: string[] | null;
    expiration_at_ms?: number | null;
  };
  const entitlement = Deno.env.get('REVENUECAT_ENTITLEMENT') ?? 'stocky_pro';
  if (!event?.app_user_id || !(event.entitlement_ids ?? []).includes(entitlement)) return ok({ ignored: true });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: member } = await admin.from('household_members').select('household_id').eq('user_id', event.app_user_id).maybeSingle();
  if (!member) return ok({ ignored: 'buyer has no home' });

  const { data: home } = await admin.from('households').select('id, unlocked_at, unlocked_until, unlocked_by').eq('id', member.household_id).single();
  if (!home) return ok({ ignored: 'no home' });
  if (home.unlocked_by && home.unlocked_by !== event.app_user_id) return ok({ ignored: 'another member pays for this home' });
  if (home.unlocked_at && !home.unlocked_until) return ok({ ignored: 'already lifetime' });

  // No expiry on the event means a lifetime (non-renewing) purchase.
  const until = event.expiration_at_ms ? new Date(event.expiration_at_ms).toISOString() : null;
  await admin
    .from('households')
    .update({ unlocked_at: home.unlocked_at ?? new Date().toISOString(), unlocked_by: event.app_user_id, unlocked_until: until })
    .eq('id', home.id);
  return ok({ updated: home.id, until });
});
