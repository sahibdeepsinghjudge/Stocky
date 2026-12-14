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
node --no-warnings --env-file=.env.local scripts/test-referral.mjs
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

## Growth: invite links and "Give 5, get 5"

- **Family invite link** `stockyapp.apnishop.in/i/<invite code>`: opens the web app (or the Android app once App Links are verified), shows "Join Sharma Home" on Welcome and fills in the code on Join. Shared from onboarding, Settings and the "Bring your family in" card on Pantry (shown when you're alone in a home of 2+ people; "Not now" hides it for 5 days).
- **Friend referral link** `stockyapp.apnishop.in/r/<referral code>`: a separate code that never lets anyone into your pantry. When a new home starts with it, `claim_referral()` gives both homes 5 extra free items (`households.bonus_items`; the referrer stops at +25). Free limit = 15 + bonus, enforced by `enforce_free_limit`. Shared from Settings → Give 5, get 5, the free-limit card and the Unlock sheet, and at the bottom of every shared shopping list.
- **Link previews** use `public/og.png` (the Play feature graphic). `invite_preview(code)` lets signed-out visitors see the home's name.
- **Android install referrer**: a Play link with `&referrer=invite%3D<code>` or `ref%3D<code>` carries the invite through the install (`checkInstallReferrer`, via expo-application). Use `playLinkWith()` once the Play listing is public.
- **Web install offer**: "Put Stocky on your home screen" card on Pantry (Chrome's install prompt, or Share → Add to Home Screen on iPhone).
- The app works before `20261216000000_growth.sql` is applied: referral UI stays hidden until the columns exist.

## Claude connector (MCP)

`supabase/functions/stocky-mcp` lets Claude list, add, update and check low-stock pantry items as a custom connector. Setup: [supabase/functions/stocky-mcp/README.md](supabase/functions/stocky-mcp/README.md).

## Play Store release (1.1.0)

1. `npx eas-cli@latest build -p android --profile production` (adds expo-application, so it's a new native build: OTA updates can't reach older builds' fingerprint).
2. Android App Links for invite links: Play Console → Setup → App signing → copy the **SHA-256** of the app signing key, then add `public/.well-known/assetlinks.json` to the web app:
   ```json
   [{ "relation": ["delegate_permission/common.handle_all_urls"],
      "target": { "namespace": "android_app", "package_name": "com.stocky.home",
                  "sha256_cert_fingerprints": ["<SHA-256 from Play Console>"] } }]
   ```
   Until then, invite links simply open in the browser (the web app handles them fully).
3. After the release is live on Play, bump `website/version.json` to `1.1.0` and the new versionCode so older installs see the update card.

## Before the first Play Store upload

- Fill in `src/constants/links.ts`: privacy policy URL, account-deletion web page URL (Play asks for both), support email.

- `com.stocky.home` is a placeholder package name and can't be changed after publishing. Confirm it.
