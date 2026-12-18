# Monkey Academy

A web onboarding funnel for a fictional monkey-training app: quiz, personalised plan, paywall, Stripe subscription checkout. A paid checkout automatically opens a Jira task for support.

> Live demo: _coming soon_

## What it does

1. **Quiz**: 9 counted steps: species, sex, the monkey's name (text), age, temperament, problems, goals, daily training time and an email step. Two info screens aren't counted in the progress bar: "You're not alone, 7 in 10" with a pictogram after the problems step, and an animated "+15% happier" chart after the daily-time step (both illustrative data). Titles can use `{name}`, so later questions read "How old is Banana?".
2. **"Building your plan"**: a loading screen where a monkey swings from vine to vine (SVG + CSS drawn in code). A Lottie file, if one is added, is lazy-loaded instead.
3. **Gift boxes** (`/gift`): pick one of three; the picked box zooms in, the lid flies off and a "−15%" coupon rises out. Every box holds 15% off the first payment (persisted).
4. **Paywall**: 1-month, 3-month (Most popular) and 12-month plans with per-month prices, the gift discount and a summary of the quiz answers.
5. **Stripe Checkout** (hosted, Test mode, `mode: 'subscription'`), then `/success` and a "Download the app" button to `/app`, a demo-end page.
6. **Back office**: Stripe sends `checkout.session.completed`, and a webhook Lambda creates a Jira issue in project `MONK` (`New subscriber: <monkey>, goals: <goals>`), at most once per Stripe event.

All quiz questions, plans and paywall copy are managed in Strapi, not hard-coded in the frontend.

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>Vite + React] -- "GET /api/onboarding" --> S[Strapi 5 CMS]
  B -- "POST { priceId, answers }" --> C[checkout Lambda<br/>Function URL]
  C -- "create session" --> ST[Stripe Checkout]
  C -. "{ url }" .-> B
  B -- redirect --> ST
  ST -- "success_url (UX only)" --> B
  ST -- "checkout.session.completed" --> W[stripe-webhook Lambda<br/>Function URL]
  W -- "conditional put" --> D[(DynamoDB<br/>processed-events)]
  W -- "search label / create issue" --> J[Jira Cloud]
  SSM[(SSM Parameter Store<br/>SecureString)] -. "secrets, once per cold start" .-> C
  SSM -.-> W
  C -. JSON logs .-> CW[CloudWatch Logs<br/>7-day retention]
  W -.-> CW
```

The browser reads all content from one custom Strapi endpoint and POSTs the chosen price plus quiz answers to the `checkout` Lambda. That Lambda checks the price against an allow-list, creates a Stripe Checkout session with the answers as metadata, and returns the hosted URL. **The webhook, not `success_url`, is the source of truth for payment.** `/success` is only a thank-you page. Work happens only after the `stripe-webhook` Lambda has verified Stripe's signature and claimed the event in DynamoDB. Secrets live in SSM. Lambda env vars hold only parameter names. Shared API shapes are in [`docs/contracts.md`](docs/contracts.md).

## Tech stack

| Part | Tools | Folder |
|---|---|---|
| CMS | Strapi 5 (TypeScript, Document Service API), SQLite locally | `cms/` |
| Frontend | Vite, React 19, TypeScript, React Router, Zustand (`persist`), CSS Modules + design tokens, `@lottiefiles/dotlottie-react`, oxlint | `web/` |
| Backend | AWS Lambda (Node.js 22, arm64, ESM), Stripe SDK, AWS SDK v3 (SSM, DynamoDB), Jira REST v3, esbuild | `functions/` |
| Infrastructure | Pulumi (TypeScript): Lambda + Function URLs, IAM, DynamoDB, SSM, CloudWatch Logs; region `eu-north-1` | `infra/` |
| Tests | Vitest (+ Testing Library and jsdom in `web/`) | `functions/`, `web/` |

## Repo layout

```
cms/        Strapi 5: question / plan / onboarding-copy types, GET /api/onboarding, seed, price guard
web/        Funnel SPA: features/{quiz,loading,paywall,success}, shared/{api,ui}, styles/tokens.css
functions/  Lambdas: src/checkout, src/stripe-webhook, src/shared (http, ssm, jira, idempotency, log)
infra/      Pulumi stack: index.ts (resources), lambda.ts (createLambda), secrets.ts (SSM params), github-oidc.ts (CI role)
.github/    workflows/ci.yml: lint, type checks, tests and builds per package, plus pulumi preview
docs/       contracts.md (API shapes), deploy-checklist.md, plans/ (subagent plans), ai-log.md
```

Each folder is an independent npm package (there are no workspaces).

## Run locally

**Prerequisites:** Node.js 22 or 24 LTS, npm.

### CMS (`cms/`)

```sh
cd cms
cp .env.example .env        # replace every "tobemodified" with a random value; set SEED=true
npm install
npm run develop -- --no-open  # http://localhost:1337/admin, API at /api/onboarding
```

`SEED=true` creates and publishes the demo questions, plans and copy, but only when the content tables are empty, so restarts don't duplicate anything. The seeded plans use placeholder `price_REPLACE_*` IDs. For a real checkout, put your Stripe Test-mode price IDs into the plans in the admin and publish them. `--no-open` stops Strapi from opening the admin in your browser on first start.

### Web (`web/`)

```sh
cd web
cp .env.example .env.local  # optional
npm install
npm run dev                 # http://localhost:5173
```

| Var | Meaning |
|---|---|
| `VITE_CONTENT_SOURCE` | `fixture` (default) reads `src/content/onboarding.json`, the test/dev content, so no CMS is needed. `snapshot` reads `src/content/onboarding.snapshot.json`, the published Strapi content pulled by `npm run content:pull` (the demo uses this). `cms` reads `${VITE_CMS_URL}/api/onboarding` live. |
| `VITE_CMS_URL` | Strapi base URL, for example `http://localhost:1337` |
| `VITE_CHECKOUT_URL` | The `checkout` Lambda Function URL. If it's empty, the paywall shows "Checkout not configured." |

`VITE_*` values are bundled into the client and are public. Never put secrets in them. Strapi's CORS allows only `http://localhost:5173`.

Other scripts: `npm run build` (`tsc -b && vite build`), `npm run lint` (oxlint), `npm run preview`.

### Functions (`functions/`)

```sh
cd functions
npm install
npm test             # vitest run
npm run typecheck    # tsc --noEmit
npm run build        # esbuild → dist/checkout/index.mjs, dist/stripe-webhook/index.mjs
```

### Deploy

Deployment needs AWS, Stripe and Jira accounts. See [`infra/README.md`](infra/README.md) (config keys, webhook registration, idempotency, logs, troubleshooting) and [`docs/deploy-checklist.md`](docs/deploy-checklist.md) (the step-by-step first deploy and smoke tests).

## Decisions and trade-offs

**Lambda Function URL instead of API Gateway.** There are two endpoints, no auth layer and no request mapping, so API Gateway would add cost and config without adding value. The Function URL handles CORS itself. The trade-offs are no throttling, WAF or custom domain out of the box. A custom domain can be added later with CloudFront. The public `checkout` can be capped with optional `reservedConcurrency`.

**SSM Parameter Store instead of Secrets Manager.** Standard `SecureString` parameters are free, while Secrets Manager charges per secret per month. No secret here needs automatic rotation. Pulumi writes the secrets from encrypted config, IAM scopes `ssm:GetParameter` to the exact ARNs, and each Lambda reads its secrets once per cold start and caches them. The downside is that a rotated value reaches warm instances only after a cold start.

**Hosted Stripe Checkout instead of an embedded or custom payment form.** Hosted Checkout gives PCI scope, 3DS/SCA, Apple Pay/Google Pay and localisation for free, and it needs only one server call. You give up control of the look and an extra redirect, which can cost some conversion. Embedded Checkout is the next step (see "What I'd do next").

**The webhook is the source of truth, and the signature is checked on the raw body.** Users can close the tab before `success_url` loads, and anyone can open that URL. So only a signed `checkout.session.completed` event counts. The handler base64-decodes the body when needed and passes the unmodified raw body to `Stripe.webhooks.constructEvent`, with no `JSON.parse` beforehand. A bad signature returns 400. The webhook holds only the signing secret, never the Stripe API key.

**DynamoDB conditional-put idempotency instead of a Jira label search alone.** Stripe delivers at least once, sometimes concurrently. Jira search is eventually consistent, so "search, then create" can produce duplicates. A conditional `PutItem` per `event.id` is an atomic lock. A `processing` lock older than 5 minutes (for example, from a timed-out run) can be reclaimed. On a Jira error the lock is released, so Stripe's retry can proceed at once. The label search `stripe-<event.id>` stays as a second guard for the case where the issue was created but marking the lock `done` failed. Items expire through TTL after 30 days.

**Paid sessions only.** A session with `payment_status !== 'paid'` returns `200 { ignored: 'not_paid' }`. A Jira task should mean a paying subscriber, not a pending payment. The cost is that some valid cases are dropped for now (see "Known limitations").

**Zustand (`persist` + selectors) instead of Redux Toolkit.** The state is a small quiz-answers slice plus a selected plan. Zustand covers that in a few lines with no providers or boilerplate. `persist` keeps answers across the Stripe redirect and reloads, and selectors limit re-renders. Redux Toolkit would pay off only with a much bigger shared state.

**Plain `fetch` instead of TanStack Query.** The app makes one read (onboarding content, cached in memory after the first load) and one mutation (create checkout). A small hook with loading, error and retry states covers it without an extra dependency. TanStack Query would be worth it once there are many queries, caching rules or background refetching.

**The gift discount is decided on the server.** The browser sends only `giftTier` (always 15 now; the server also accepts 10 and 20). `checkout` maps it through an allow-list (`GIFT_COUPONS`, from Pulumi config) to a Stripe coupon (`duration: once`) and puts it in `discounts`. The client never sends a price or a percentage, so it can't invent a discount; at worst a user claims the top tier, which is an accepted cost.

**Answers keyed by a stable question slug, not by position.** Version 1 keyed answers by question `order` ("1".."4"), and `checkout`, the paywall summary and the contract all assumed that mapping. Adding "sex" as step 2 would have written it into Stripe's `age` metadata with no error. Each question now has a `slug` (`species`, `sex`, `age`…), and the API returns one ordered `steps` list (question, info, email) with gaps in `order` (10, 20, 30…), so an editor can insert a screen without renumbering. A one-off, idempotent Strapi upgrade step moved the existing content over without touching the plans' real price IDs, and the browser store migrates persisted v1 answers the same way.

**Contract-first, independent npm packages instead of workspaces.** `docs/contracts.md` fixes the HTTP shapes before any code exists, so the CMS, web and functions could be built in parallel. Separate packages keep each deploy unit's dependencies isolated (for example, `infra/` and `cms/` stay on TypeScript 5.x for Pulumi and Strapi, while `web/` and `functions/` use 7.x). The cost is that the types are mirrored by hand (`web/src/shared/api/types.ts`) instead of being shared.

**Strapi 5 Document Service middleware instead of lifecycle hooks.** Strapi 5 recommends Document Service middlewares over DB lifecycles, which fire per locale and draft/publish row and are easy to get wrong. A middleware registered in `register()` rejects any Plan whose `stripePriceId` doesn't start with `price_`, whether it's created through the admin, REST or the seed.

**Explicit esbuild with `.mjs` output instead of Pulumi `CallbackFunction`.** `CallbackFunction` serialises closures, which hides what actually ships and couples the runtime code to the IaC. Here, `functions/` builds one ESM bundle per handler and Pulumi zips `dist/<name>`. `.mjs` is treated as ESM by Lambda without a `package.json` in the zip. A `createRequire` banner keeps bundled CommonJS dependencies working.

**Content snapshot instead of a hosted Strapi.** Hosting Strapi means a database, a server and admin security for content that changes rarely. Instead, `npm run content:pull` (in `web/`) fetches `/api/onboarding` from Strapi, validates it (for example, it refuses the seed's placeholder price IDs) and writes `src/content/onboarding.snapshot.json`. That file is committed, and Vercel builds the static frontend from it. Publishing content means pulling, committing and pushing. The cost is that editors can't publish on their own. With a hosted Strapi, the same script would run in the build, triggered by a Strapi webhook.

## Known limitations

- `no_payment_required` sessions (for example, 100% coupons or free trials without upfront payment) and async payment methods (`checkout.session.async_payment_succeeded`) don't create a Jira task. Only `paid` is handled.
- Strapi isn't hosted. It runs locally only, with SQLite, and the demo ships a committed content snapshot.
- Checkout works only on the production demo domain and `localhost:5173`. Vercel preview deployments get random URLs that aren't in the Function URL's CORS list.
- Lambda bundles aren't minified (on purpose, for readable CloudWatch stack traces), so they are about 2 MB each.
- No `web/public/monkey.lottie` is committed. The loading screen uses the SVG swinging-monkey scene; the Lottie path is only used if that file exists.
- The email is collected and sent to Stripe as `customer_email`, but nothing is emailed yet (no sending domain). Matching the paid user with an app account is planned (`docs/plans/backlog.md`, B2).

## Testing

| Package | Tests | Covers |
|---|---|---|
| `functions/` | **191** in 6 files | Gift tier validation and the coupon allow-list (`discounts`), Answer keys by question slug, email / funnel-user-ID / consent validation, `customer_email` and `client_reference_id` on the session, a check that the email never reaches logs, metadata or Jira, request validation and price allow-list, return URL per allow-listed origin, Stripe session params and metadata limits, HTTP helpers (base64 bodies), the webhook (real Stripe signatures with a test secret, bad and missing signature, ignored and unpaid events, duplicate, in-progress and Jira-failure paths), DynamoDB idempotency against an in-memory fake with a controllable clock (stale-lock reclaim at exactly 5 minutes), the Jira client and ADF builder |
| `web/` | **140** in 12 files | Header grid, loading checklist sequence, `/success` → `/app`, pictogram, plan pricing (per-month, discounted first payment, renewal text), three gift boxes and no re-pick, name capitalisation, store migration v2→v3, Progress bar (done vs current step, hidden on info screens), step rules per step type, `{name}` titles, email and name validation, store migration v1→v2 (order keys → slugs), quiz store (persist, answers), paywall summary helpers, content source selection, the content-snapshot validator, checkout API client (error mapping, https-only redirect), and a flow integration test through the router |

```sh
(cd functions && npm test && npm run typecheck)
(cd web && npm test && npm run lint && npm run build)
(cd infra && npm run typecheck)
(cd cms && npm run typecheck)
```

`cms/` has no automated tests (type check only). The price guard and CORS were checked by hand.

**CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs all of the above on every push to `main` and every pull request, one job per package, plus `pulumi preview` for the `dev` stack. The preview job gets AWS access through GitHub OIDC: it assumes an IAM role with no long-lived keys and a single permission, `dynamodb:DescribeTable` on the project's table. A preview diffs the program against the Pulumi Cloud state, and only the DynamoDB table's diff calls AWS (found from the first CI failure, not guessed). It runs only on `main` and same-repo PRs, since the Pulumi token can decrypt stack secrets. Setup: [`infra/README.md`](infra/README.md#ci-pulumi-preview-from-github-actions).

## How this was built with AI

Claude Code acted as tech lead and orchestrator. It wrote `CLAUDE.md`, the API contracts and one plan per task in [`docs/plans/`](docs/plans/). Each plan went to a subagent that owned a fixed set of files, so several tracks (CMS, web, functions/infra) could run in parallel without conflicts. The orchestrator reviewed every result and re-ran the builds, type checks and tests before accepting it. One example: in review it caught a cross-track bug where the Stripe client's budget (8 s timeout plus 1 retry) was longer than the `checkout` Lambda's 10 s timeout. The fix was a 5 s Stripe timeout and a 15 s Lambda timeout, and from then on the plans include explicit cross-component budgets. Every prompt, model, outcome and AI mistake is recorded in [`docs/ai-log.md`](docs/ai-log.md).

## What I'd do next

- **CD**: `pulumi up` on merge to `main`, behind a GitHub environment with required reviewers (needs a separate role that can actually deploy).
- **Hosted Strapi** (or a headless SaaS CMS) with a publish webhook that rebuilds the demo, so editors can publish without a developer.
- **A/B testing the paywall**: plan order, copy and pricing variants, with conversion tracked per variant.
- **Embedded Stripe Checkout** to keep users on the page.
- **Zendesk** (or similar) as the support target next to, or instead of, Jira.
- **Observability alarms**: CloudWatch alarms on Lambda errors and throttles, plus a metric filter on `jira.error` and `idempotency.error`.
