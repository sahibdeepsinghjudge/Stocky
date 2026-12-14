# stocky-mcp: Stocky as a Claude connector

A remote MCP server (Streamable HTTP, stateless) on Supabase Edge Functions. Once it's added as a
custom connector, Claude can work with one home's pantry:

| Tool | What it does |
|---|---|
| `list_pantry_items` | Everything in the pantry with the estimated amount left, days left, run-out date and status (out / low / soon / plenty). Optional `search` and `status` filters. |
| `get_low_stock` | Items finished or running out within `within_days` (default: the home's low-stock alert setting), soonest first, with whether each is on the shopping list. |
| `add_pantry_item` | Groceries bought: restocks an existing item (what's left + what was bought) or adds a new one, from the catalog when the name or alias matches (`doodh` → Milk), otherwise as a custom item. Converts kg/l. |
| `update_pantry_item` | What's really left (`finished`, `left_fraction`, `left_amount`), which feeds the same usage learning as the app, or the usage settings (`people`, `lasts_days`, `use_per_person_per_day`, `learning`). |

The math (burn-down, learning, paused homes, units) is a copy of `src/lib/stock.ts`, `learning.ts` and
`units.ts` in `stock.ts` here: change both together. There is no delete tool on purpose.

## How access works

Claude's connector can't sign in to Supabase, so each person makes a **connector token**
(`stk_` + 64 hex characters). Only its SHA-256 is stored (`public.connector_tokens`). The function runs
with the service role, finds the token's owner and acts on **the home they belong to now**; every
query is filtered to that `household_id` (`store.ts`). Leaving the home or deleting the account
stops the token working. The function is deployed with `verify_jwt = false` (set in `supabase/config.toml`).

The token is part of the connector URL, so treat the URL like a password.

## Deploy

```bash
npx supabase link --project-ref <ref>        # once
npx supabase db push                         # adds connector_tokens (migration 20261214000000)
npx supabase functions deploy stocky-mcp --no-verify-jwt
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided to Edge Functions automatically: no secrets to set.

## Make a token

**In the app (web for now):** Settings → Connect Claude → Create link. It shows the full connector
URL once, with a copy button. Only a hash is stored, so the app can't show it again: "Make a new link"
replaces it (the old one stops working), and "Turn off" removes it. The Android app hides this until
`connectorSupported` in `src/lib/connector.ts` is opened up (copying there will need `expo-clipboard`).

**From the SQL editor**, for the account whose home Claude should see:

```sql
select public.issue_connector_token('you@example.com');
```

It returns the token once. (Signed-in users can also call `create_connector_token()` over RPC, e.g. from a
future "Connect Claude" screen.) To cut a connector off:

```sql
delete from public.connector_tokens
where user_id = (select id from auth.users where email = 'you@example.com');
```

`last_used_at` shows when each token was last used.

## Add it to Claude

Settings → Connectors → **Add custom connector**:

- Name: `Stocky`
- URL: `https://<ref>.supabase.co/functions/v1/stocky-mcp/stk_...` (your token as the last path segment)

Leave the OAuth fields empty. `?key=stk_...` or an `Authorization: Bearer stk_...` header also work for other MCP clients.

Then try: "What's running low at home?", "I bought 2 kg atta and a dozen eggs", "We finished the milk",
"Rice is about half left".

## Test

```bash
deno test --allow-net supabase/functions/stocky-mcp/mcp.test.ts
```

Runs a real MCP client against the handler with an in-memory pantry.
