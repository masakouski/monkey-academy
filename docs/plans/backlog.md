# Backlog (not scheduled)

Ideas agreed for later. Each becomes a `wave-N-*.md` plan when picked up.

## B1 — Show the benefit with animation
**Why:** the paywall converts better when the user *sees* the outcome before the price, not just a feature list.
- **Projection chart** ("your monkey with a plan vs without"): an animated line from today's chaos level to the goal, with the target date computed from quiz answers (species, age, number of problems). SVG + CSS, no chart library.
- **Personalised plan reveal** on the loading screen: checklist items ticking off ("Analysing 3 problems… Matching 12 exercises… Plan ready"), driven by the user's own answers.
- **Before/after cards** on the paywall for the problems the user picked (e.g. "Biting → calm greetings in ~3 weeks").
- Constraints: all texts in Strapi (new fields on `onboarding-copy` / per-problem copy); `prefers-reduced-motion` shows the final state with no motion; 375px first; no Woofz texts or illustrations; animations lazy-loaded, out of the main chunk.
- Open question: are the projections honest enough to show? Label them as estimates.

## B2 — Match the funnel user with the in-app user (email step)
> Steps 1–2 (email step, `customer_email`, `client_reference_id`) move into `wave-7-funnel-v2.md`. The `users` record and the app sign-in stay here.

**Problem:** today the only identity is the Stripe customer's email, typed on Stripe's page. The app has no way to know that a newly installed app belongs to someone who paid.

**Proposal:**
1. **Email step before the paywall** ("Where should we send your plan?"), with a consent checkbox. This is standard in quiz funnels. It also enables abandoned-checkout emails, and the plan can be "sent" even if the user doesn't pay.
2. `checkout` gets `{ priceId, answers, email }` and creates the session with `customer_email` (prefilled, so the user doesn't type it twice) and `client_reference_id` = a funnel user ID (UUID generated in the browser and persisted in Zustand).
3. The webhook (source of truth) upserts a **user record** keyed by email: `{ email, funnelUserId, stripeCustomerId, subscriptionId, answers }` (a DynamoDB `users` table, or the app's real backend).
4. **Handoff to the app:** `/success` and the welcome email say "download the app, sign in with the same email". Sign-in uses a magic link or OTP to that email, so no password is created in the funnel. Optional: a deep link with a one-time token so the app opens already signed in.
5. The app reads the user record (entitlement = active Stripe subscription) and personalises from the stored quiz answers.

**Rules:** email is PII. Never log it (structured logs already exclude it). Don't put it in Stripe metadata or Jira beyond what support needs. GDPR consent text in Strapi. Validate the format client-side and server-side.

**Contract changes:** `CheckoutRequest.email`, `client_reference_id`; update `docs/contracts.md` first, then cms/web/functions in parallel tracks.

**Alternatives considered:** collect the email only on Stripe (current; no lead capture, and the match only happens after payment), or create a full account with a password in the funnel (more friction, lower conversion).

## B3 — Mini-game at the end to earn a discount
**Why:** gamified discounts ("spin / play to unlock your offer") lift paywall engagement and make the discount feel earned rather than given away. It also fits the monkey theme.

**Proposal:**
1. After the plan reveal and before the paywall (or as a paywall overlay), show a short original mini-game, 10–20 s. Example: "catch the bananas": the monkey moves left/right and catches falling bananas while dodging peels. Alternatives: a match-3 grid of 3×3 tiles, or a tap-the-monkey reaction game. It must be our own design, not a clone of an existing game.
2. Every outcome wins something. The score maps to a discount tier (e.g. 10% / 20% / 30%), with a guaranteed minimum so nobody "loses" right before the paywall. Show the result ("You earned 20% off!") and then a countdown on the paywall.
3. **The server picks the coupon; the client never sends a price or a percentage.** The browser sends only the tier it claims; `checkout` validates it against an allow-list and maps it to a Stripe **coupon / promotion code** (`discounts: [{ coupon }]` in the Checkout Session). Accept that a determined user can always claim the top tier, and size the tiers with that in mind. Optional hardening: a short-lived signed token issued at game start.
4. A "Skip" button is always visible and gives the base discount. The game must never block reaching the paywall.

**Constraints:**
- Lazy-loaded chunk (`React.lazy`). Canvas or DOM + `requestAnimationFrame`, no game engine.
- 375px first, touch + keyboard controls (arrow keys), visible focus.
- `prefers-reduced-motion` → swap in a static alternative (tap to reveal a card) with the same tiers.
- Screen-reader announcement of the result (`aria-live`).
- Copy and tier thresholds in Strapi. Earned tier persisted in Zustand so a refresh doesn't replay the game for a better result.
- Coupons created in Stripe **Test mode** only.

**Contract changes:** `CheckoutRequest.discountTier` (optional enum). Update `docs/contracts.md` first, then cms (copy, tiers) / web (game) / functions (coupon mapping, allow-list) in parallel tracks.

**Open questions:** placement (before the paywall vs an overlay on it)? Does the discount stack with the intro price, or replace it? Does it fit the "honest funnel" tone from B1?

## B4 — Upsell: a one-time offer next to the subscription
**Why:** funnels earn a large share of revenue from one-time add-ons sold right before or right after the subscription payment, when intent is highest.

**Offer ideas (original, monkey-themed):** "Treat recipes for picky monkeys" guide ($4.99), "Personal video review of your monkey's first week" ($14.99), "Lifetime trick library" ($19.99).

**Two ways to sell it with Stripe:**
1. **Order bump on the paywall** (simplest): a checkbox "Add the treat recipes guide for $4.99". `checkout` adds a second line item with a one-time price to the same subscription Checkout Session (Stripe allows one-time prices in `mode: subscription`; they're charged with the first invoice). Allow-list the one-time price IDs like the plans.
2. **One-click upsell after payment** (higher conversion, more work): `/success` shows the offer; a new `upsell` Lambda charges the saved card off-session (PaymentIntent with the customer's default payment method from the subscription, `off_session: true, confirm: true`), handling 3DS (`requires_action` → fall back to a hosted page). Needs a short-lived signed token from the webhook/success flow so only the payer can trigger it.

**Rules:** offers and prices in Strapi; the webhook adds the upsell to the Jira task; never double-charge (idempotency key per session + offer).
