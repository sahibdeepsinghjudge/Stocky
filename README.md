# Stocky

Know what's at home. A family pantry tracker: React Native (Expo SDK 58) + Supabase.

## Run it locally

1. Start Docker Desktop, then the local backend (applies `supabase/migrations`):
   ```bash
   npx supabase start -x studio,imgproxy,vector,logflare,edge-runtime,storage-api,supavisor
   ```
2. `.env.local` already points at local Supabase. On an Android emulator change the URL to `http://10.0.2.2:54321`.
3. Build and open a development build (Expo Go won't work: it doesn't include `react-native-keyboard-controller`):
   ```bash
   npx expo run:ios      # or: npx expo run:android
   ```
4. Sign-in codes don't go to a real inbox locally. Open Mailpit at http://127.0.0.1:54324 to read them.

Checks without a phone (local Supabase running):
```bash
node --no-warnings --env-file=.env.local scripts/test-onboarding.mjs
node --no-warnings --env-file=.env.local scripts/test-pantry.mjs
node --no-warnings --env-file=.env.local scripts/test-parse-list.mjs
node --no-warnings --env-file=.env.local scripts/test-shopping.mjs
node --no-warnings --env-file=.env.local scripts/test-lifetime.mjs
node --no-warnings --env-file=.env.local scripts/test-account.mjs
node --no-warnings scripts/test-learning.mjs
node --no-warnings scripts/test-reminders.mjs
node --no-warnings scripts/test-streak.mjs
```

## Flow built so far

Welcome → email → 6-digit code → your name → start a new home (name + people count → invite code to share) **or** join with a family code → ready → Pantry (placeholder).
Quitting halfway resumes at the right step. Route guards live in `src/app/_layout.tsx`.

## Moving to your cloud Supabase project

- `npx supabase link --project-ref <ref>` then `npx supabase db push`.
- Authentication → Email templates: put `{{ .Token }}` in **Magic link** and **Confirm signup** (copy `supabase/templates/otp.html`), or people get a link instead of a code.
- Set up custom SMTP before launch; Supabase's built-in mailer is rate-limited.
- Replace the two values in `.env.local` with the project URL and publishable key.

## Plans (free up to 15 items; Monthly, Yearly or Lifetime for the whole home)

The database refuses a 16th pantry item unless the home is unlocked (`unlocked_until` null = lifetime, otherwise the subscription's end date). Only the `verify-unlock` function and the `revenuecat-webhook` write it.

1. Play Console → Monetize: a one-time product `stocky_lifetime` (₹249) and a subscription with monthly + yearly base plans, priced in INR.
2. RevenueCat: entitlement `stocky_pro` attached to all three; current offering with **Monthly**, **Annual** and **Lifetime** packages.
3. `.env.local`: `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY=goog_…`.
4. Server: `npx supabase secrets set REVENUECAT_SECRET_KEY=sk_… REVENUECAT_WEBHOOK_SECRET=<random>`, then `npx supabase functions deploy verify-unlock` and `npx supabase functions deploy revenuecat-webhook --no-verify-jwt`.
5. RevenueCat → Integrations → Webhooks: URL `https://<project>.supabase.co/functions/v1/revenuecat-webhook`, Authorization header `Bearer <REVENUECAT_WEBHOOK_SECRET>`.
6. Test with a Play licence tester (subscriptions renew every few minutes in test mode).

Try the paid state locally: `node --env-file=.env.local scripts/unlock-home.mjs you@example.com` (`--lock` to undo; needs `SUPABASE_SECRET_KEY`).

## Claude connector (MCP)

`supabase/functions/stocky-mcp` lets Claude list, add, update and check low-stock pantry items as a custom connector. Setup: [supabase/functions/stocky-mcp/README.md](supabase/functions/stocky-mcp/README.md).

## Before the first Play Store upload

- Fill in `src/constants/links.ts`: privacy policy URL, account-deletion web page URL (Play asks for both), support email.

- `com.stocky.home` is a placeholder package name and can't be changed after publishing. Confirm it.
