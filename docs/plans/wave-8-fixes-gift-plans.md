# Plan W8 — Fixes, empathy screen, gift box discount, 3 plans

**Status:** deployed 2026-12-18 (`pulumi up` first, then push). Live checkout verified: 3 months + gift 15% → $21.24, tier 25 → 400. Gift tiers and the order of the info screens changed in wave 9.
**Owner:** orchestrator (contract, fixture, Stripe test objects, Pulumi config), then three tracks: A cms, B web, C functions + infra.

## Part 1 — Fixes (web, from the user's test on the live demo)
1. **Progress bar not centred on mobile.** The header is `[Back][bar][counter]`; Back is wider than the counter, so the bar sits right of centre. Fix: a 3-column grid with equal side columns (`1fr`-free: fixed equal widths, e.g. `minmax(4.5rem, auto)` both sides), bar in the middle column. Back stays reserved (invisible) on step 1 and on info steps the bar column is empty.
2. **Loading checklist.** Items become a left-aligned column (icon column, then text to the right of it), the whole block centred under the title. Each item first shows a small spinning circle, then it turns into a check mark; items complete one after another across `LOADING_DURATION_MS`. Reduced motion: no spin, checks appear in sequence.
3. **Focus ring on the title after the Stripe redirect.** Headings get focus programmatically for screen readers (keep that), but the visible ring is not wanted there. Global rule: `[tabindex='-1']:focus { outline: none; }` for headings that are focused by code only. Real interactive elements keep their focus ring.
4. **"Download the app" on `/success`.** A button leads to a new route `/app` ("Demo end"): explains this was a demo of a possible onboarding funnel, what a real product would do next (download from the store, sign in with the same email by a one-time code, the paid plan is already there), placeholder store badges (disabled, labelled "Demo"), and "Start over" (resets the quiz). Copy from Strapi.

## Part 2 — Empathy screen
- New info screen right after Problems: **"You're not alone"**, stat `7 in 10`, label "monkey owners deal with the same chaos", body "Mischief is how clever monkeys test their world. It's a phase, not a verdict — and it responds to training." Footnote "Illustrative data. Monkey Academy is a demo app."
- Visual: a **pictogram** of 10 monkey heads, 7 filled with the brown accent; they pop in one by one (reduced motion: static).
- InfoStep gets `visual: 'moodChart' | 'pictogram'` and `pictogramFilled: number | null` (0–10).
- The "+15% happier" chart moves after Goals so two info screens never follow each other. New order: … 60 problems · **62 empathy** · 70 goals · **75 +15%** · 80 dailyTime · 90 email.

## Part 3 — Three plans
- 1 month $9.99 · **3 months $24.99 (Most popular, highlighted)** · 12 months $59.99. Stripe price for 3 months created in test mode: `price_1Uo0zt10SXlVtqspzPmLbz6c` (recurring, `interval=month`, `interval_count=3`).
- `Plan.period`: `'month' | 'quarter' | 'year'`; new `priceAmount` (integer, minor units) and `currency` (ISO, lower case). The paywall shows the per-month equivalent ("$8.33 / month") computed from them, and the discounted first payment when a gift is won.
- Plans are sorted by billing length (month, quarter, year), not alphabetically.
- Allow-list: add the new price to Pulumi `allowedPriceIds`.

## Part 4 — Gift box before the paywall
- New route `/gift` between `/loading` and `/paywall`. A closed gift box wobbles gently; "Tap to open". On tap (or Enter/Space, it's a real button) the lid flies off, confetti bits, and the result: **"You unlocked 15% off your first payment"** + "Claim my discount" → `/paywall`.
- Tiers: 10 / 15 / 20 %. The browser picks one (weights 50 / 35 / 15), once; it's persisted (`giftTier`) so a reload or Back doesn't re-roll. Coming back to `/gift` shows the opened box.
- Paywall: a "−15% gift applied" badge, each plan shows the struck-through price and the discounted first payment; the subscription renews at the regular price (coupon `duration: once`).
- **The server decides the coupon, the client only names the tier.** `CheckoutRequest.giftTier?: 10 | 15 | 20`; `checkout` maps it through an allow-list (`GIFT_COUPONS` env from Pulumi config `giftCoupons`: `{"10":"monkey-gift-10", …}`) to `discounts: [{ coupon }]`. Unknown tier → 400. A user can always claim 20 %; that's an accepted cost (same as backlog B3).
- Coupons created in test mode: `monkey-gift-10`, `monkey-gift-15`, `monkey-gift-20` (`percent_off`, `duration=once`).
- Reduced motion: the box opens with a fade, no wobble or confetti. Screen readers: the result is announced (`aria-live="polite"`).
- Copy in Strapi (`onboarding-copy`): `giftTitle`, `giftSubtitle`, `giftTapLabel`, `giftResultTitle` (with `{percent}`), `giftResultText`, `giftCtaLabel`.

## Contract changes
See `docs/contracts.md` (updated first by the orchestrator): `InfoStep.visual`, `InfoStep.pictogramFilled`, `Plan.period` + `priceAmount` + `currency`, new copy fields (gift + demo end), `CheckoutRequest.giftTier`, metadata `giftTier`.

## Tracks
- **A — cms:** schema changes (info-screen `visual`, `pictogramFilled`; plan `period` enum + `priceAmount` + `currency`; copy fields), controller (plan sort by billing length, new fields), seed (3 plans, both info screens, new copy), idempotent `upgrade-v3` for the existing DB:
    - add the empathy screen if missing; move the "+15%" screen 65 → 75 only if it's still at 65;
    - set `visual` on existing info screens;
    - fill `priceAmount`/`currency` on existing plans from their `priceLabel` (only if empty);
    - create the 3-month plan if no `quarter` plan exists, with `stripePriceId` from env `UPGRADE_QUARTER_PRICE_ID` (skip with a warning if unset), make it the only `highlighted` plan;
    - fill empty copy fields.
  Never change an existing plan's `stripePriceId`.
- **B — web:** Part 1 fixes first, then the pictogram visual, plans UI (3 cards, Most popular badge, per-month price, discount), `/gift`, `/app`, store `giftTier` (persist v2 → v3 migrate), checkout sends `giftTier`, tests.
- **C — functions + infra:** `giftTier` validation + coupon mapping (`GIFT_COUPONS` env, parsed like the price allow-list), `discounts` on the session (check it doesn't conflict with any existing `allow_promotion_codes`), metadata `giftTier`, Jira description line "Gift discount: 15%". Infra: read `giftCoupons` config, pass `GIFT_COUPONS` env. Tests.

## Then (orchestrator)
Review, run Strapi upgrade on the real DB with `UPGRADE_QUARTER_PRICE_ID` (backup first), `content:pull`, commit, `pulumi config set` (price + coupons), `pulumi up`, push, E2E on the demo with a gift tier → Stripe session has the coupon, Jira shows the gift.

## Not in this wave
- Upsell (one-time offer): backlog B4.
