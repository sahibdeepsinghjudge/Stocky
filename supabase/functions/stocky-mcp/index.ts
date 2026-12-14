// Stocky MCP server: lets Claude (as a custom connector) list, add, update and check
// low-stock pantry items for one home. See README.md in this folder for setup.
//
// Auth: a connector token (public.connector_tokens) instead of a Supabase session, so this
// function runs with verify_jwt = false and uses the service role. Every query in store.ts is
// filtered to the token owner's current household.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { makeHandler } from './server.ts';
import { openStore } from './store.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(makeHandler((token) => openStore(db, token)));
