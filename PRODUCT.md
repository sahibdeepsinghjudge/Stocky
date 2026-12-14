# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users

People in India who share a kitchen: families first, and also couples and flatmates. Usually one person runs the kitchen and does most of the shopping, and everyone else at home checks the pantry and adds to the list. The job: always know what's at home and what's about to run out, so nobody double-buys or comes home without the atta.

## Product Purpose

Stocky is a shared pantry tracker for the home. You add what you have once; Stocky estimates how long each thing will last, warns before it runs out, and keeps one shopping list that everyone at home sees. Success means the home stops running out of everyday staples and stops buying what's already in the cupboard, with very little typing.

## Positioning

What an ordinary shopping-list app can't truthfully claim:

- **Predicts run-outs.** Each item burns down on its own estimate (per-person daily use × people using it), so Stocky knows what's running low without anyone counting stock.
- **Learns your home.** When someone says "finished" or "still some left", the estimate moves toward how fast this home actually uses that item.
- **Family in sync.** One live pantry and one live list for everyone in the home, joined with an invite code.

## Operating Context

- Used on a phone, in short moments: in the kitchen when something is finished, in the evening when planning, and in the shop while ticking things off.
- Shopping lists often arrive as WhatsApp messages or order summaries; Stocky reads pasted lists on the phone (no AI, no network) in English and common Hindi names (atta, dahi, pyaz).
- Quantities are in g, ml or pieces and show as kg, L, "6 eggs" and so on. The catalog is Indian-household staples.
- Reminders are local notifications, at most one an evening: "running low" at 6 pm, "is it finished?" at 8 pm.

## Capabilities and Constraints

- Pantry with run-out estimates and a "Running low" view; per-item "Lasts about" overrides and a learning on/off switch.
- Shared shopping list, auto-sorted into aisles, with suggestions for low items; "Done shopping" restocks the pantry.
- "Is it finished?" prompts that feed the learning; home-wide pause for when everyone is away.
- Streaks, sounds and haptics; mascot colour picked per person.
- Growth: one-tap family invite links (WhatsApp first), a "Bring your family in" nudge, and "Give 5, get 5" friend referrals (both homes get 5 extra free items, referrer capped at +25). Shared shopping lists carry a referral link.
- Free for up to 15 pantry items per home, plus any referral bonus. Unlock is per home (everyone at home included) through monthly, yearly or lifetime plans via RevenueCat. Final store prices are not settled.
- Stack: Expo (SDK 58) + Supabase. Android and the Play Store come first; iOS and web come later.
- One Stocky look on every platform (custom controls that look the same on Android, iOS and web), while still honouring each OS's system behaviour: Back gesture, safe areas and insets, Reduce Motion / Remove animations.
- Open before launch: privacy-policy and account-deletion URLs and the support email (placeholders in `src/constants/links.ts`); custom SMTP for sign-in codes.

## Brand Commitments

- Name **Stocky**, with a lowercase "stocky" wordmark.
- The mascot is the jar from the logo. Its fill level shows how stocked the home is, and it speaks in first person ("I'll sort it out!").
- Voice: warm, plain and brief. Short sentences, everyday Indian-English grocery words, no jargon.
- Motion is playful through what moves, never through bounce or overshoot (confirmed by the user, 2 Nov 2026).
- Brand assets: `assets/brand/` (logo, maskable logo, jar in light and dark), app icons and splash in `assets/images/`, sounds in `assets/sounds/`.

## Evidence on Hand

- Starting catalog of about 63 Indian household items: `supabase/migrations/20261025000300_catalog_seed.sql`.
- No testimonials, user numbers, reviews or press yet. Future work must not invent any.

## Product Principles

1. **Know without counting.** Estimates do the work; people only correct them when reality differs.
2. **One home, one truth.** Everyone at home sees the same pantry and list, live.
3. **Learn quietly.** Every answer makes the next estimate better, without asking for extra effort.
4. **Never nag.** At most one reminder an evening, and nothing about things already on the list or while the home is paused.
5. **Fast in the moment.** Adding, ticking and restocking take a tap or two, standing in the kitchen or the shop.
