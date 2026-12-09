# Plan W6 — Public demo on Vercel

**Owner:** orchestrator (two small tracks, done inline).
**Goal:** a public URL where anyone can run quiz → paywall → Stripe Checkout (Test mode) → `/success`, with a Jira issue created by the deployed webhook. Strapi stays local.

## Track A — content snapshot (`web/`)
- New content source `snapshot` → `src/content/onboarding.snapshot.json`. The existing `onboarding.json` stays the **test/dev fixture**: tests depend on its IDs and texts.
- `scripts/pull-content.mjs` (`npm run content:pull`): GET `${CMS_URL:-http://localhost:1337}/api/onboarding`, validate (questions/plans/copy present; every `stripePriceId` starts with `price_` and isn't a `price_REPLACE_*` placeholder), write pretty JSON. Exits non-zero on any problem, so a broken snapshot is never written.
- The snapshot is committed. Publishing content = run Strapi locally → `npm run content:pull` → commit → push → Vercel rebuilds. (Not literally "at build time": Vercel can't reach a local Strapi. A hosted Strapi would allow a real build-time pull or a deploy hook.)
- Loader: `VITE_CONTENT_SOURCE=snapshot` loads the snapshot via its own dynamic import (separate chunk, like the fixture).
- Tests: the loader picks the snapshot when asked to; a validation unit test for the pull script's checker.

## Track B — return URL per origin (`functions/`, `infra/`)
- Today `success_url`/`cancel_url` use one `WEB_URL`. With a demo domain, local dev would get redirected to the demo after paying.
- `checkout` uses the request `Origin` header when it is in the allow-list (`ALLOWED_ORIGINS`, same list as the Function URL CORS), else falls back to `WEB_URL`. Only allow-listed values can be used, so this isn't an open redirect.
- Infra passes `ALLOWED_ORIGINS` to the Lambda. Config: add the Vercel origin to `allowedOrigins`; set `webUrl` to the Vercel origin (default for non-browser calls).
- Tests: allowed origin → used; unknown origin → `WEB_URL`; missing origin → `WEB_URL`.

## Track C — Vercel (user does the account parts)
- `web/vercel.json`: SPA rewrite to `/index.html` (deep links like `/success?session_id=…` after the Stripe redirect).
- User: Vercel → Import the GitHub repo → Root Directory `web` → framework Vite → env `VITE_CONTENT_SOURCE=snapshot`, `VITE_CHECKOUT_URL=<checkoutUrl>` → Deploy. Vercel then redeploys on every push to `main` (frontend CD for free).
- Then: `pulumi config set --path 'allowedOrigins[1]' https://<project>.vercel.app`, `pulumi config set webUrl https://<project>.vercel.app`, `pulumi up`.
- Known limit: Vercel **preview** deployments get random URLs that aren't in CORS, so checkout works only on the production domain.

## Done when
- `web` and `functions` tests, lint, type checks and builds green; CI green.
- Demo URL: full E2E with card 4242 → `/success` on the demo domain → new MONK issue.
- README: live demo link, "Build-time content" decision rewritten to match, limitation about preview URLs.
