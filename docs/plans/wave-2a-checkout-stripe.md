# Plan W2-A — Stripe Checkout in `checkout` Lambda + front wiring

**Spec:** `monkey-academy.md` Step 4. **Contract:** `docs/contracts.md` (`POST {CHECKOUT_URL}`). Read `CLAUDE.md` first.
**Scope:** `functions/src/checkout/**`, `web/src/shared/api/checkout.ts` and tests, `web/src/features/paywall/**` only if needed, `web/src/content/onboarding.json` only if needed. **Do NOT edit** `functions/package.json`, `functions/scripts/build.mjs`, `functions/src/shared/**`, or `infra/**` — another agent owns them. `stripe` is already installed in `functions/`. No commits, no network calls to Stripe.

## Tasks
1. `checkout` handler (POST only, 405 otherwise):
   - parse JSON body via `readBody`; invalid JSON / wrong shape → 400 `invalid_request`. Validate: `priceId` string, `answers` object of `string[]`, limit sizes (≤ 10 keys, ≤ 10 values each, ≤ 64 chars per value).
   - `priceId` must be in env `ALLOWED_PRICE_IDS` (comma-separated) → else 400 `invalid_price`.
   - Stripe client created lazily once per cold start from `getSecret(process.env.STRIPE_SECRET_PARAM)`.
   - `stripe.checkout.sessions.create({ mode: 'subscription', line_items: [{ price, quantity: 1 }], success_url: WEB_URL + '/success?session_id={CHECKOUT_SESSION_ID}', cancel_url: WEB_URL + '/paywall', metadata: { monkey, age, problems, goals } })` — metadata per contract (answers keys "1".."4"), each value truncated to 500 chars.
   - return 200 `{ url }`. Stripe errors → log (no secrets, no PII) + 500 `internal`.
   - env: `STRIPE_SECRET_PARAM`, `ALLOWED_PRICE_IDS`, `WEB_URL` (fail fast with 500 + error log if missing).
2. Refactor for testability: pure `validateRequest()` and `buildSessionParams()` exported; Stripe client injectable/mocked via `vi.mock`.
3. Vitest: 405; bad JSON → 400; disallowed priceId → 400 `invalid_price`; base64 body works; happy path calls Stripe with expected params and returns url; Stripe throws → 500.
4. Web: confirm `startCheckout` matches contract and error codes (already implemented in wave 1 — adjust only if mismatched). Add a test for `invalid_price` message if missing.

## Done when
`functions`: `npm run build`, `npx tsc --noEmit`, `npx vitest run` pass. `web`: build, lint, vitest pass.

## Report back
Files, commands + output, deviations, doubts.
