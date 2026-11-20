# Monkey Academy — CLAUDE.md

Web onboarding funnel for a fictional monkey-training app (Woofz-style): quiz → personalised plan → paywall → Stripe Checkout (subscription) → thank-you. A paid checkout auto-creates a Jira task for "support". Portfolio project covering the nove8 job stack.

Full spec (Russian, source of truth): `monkey-academy.md` (local only, gitignored — contains personal data). When this file and the spec disagree, the spec wins — then update this file.

## Monorepo layout
- `cms/` — Strapi 5 (TypeScript, SQLite locally)
- `web/` — Vite + React + TypeScript, Zustand, CSS Modules, Lottie (`@lottiefiles/dotlottie-react`)
- `functions/` — two AWS Lambdas: `checkout`, `stripe-webhook` (bundled with esbuild, `--platform=node --target=node22`)
- `infra/` — Pulumi (TypeScript), stack `dev`, region `eu-north-1`
- `docs/` — `contracts.md` (API shapes shared by all parts), `plans/` (subagent task plans), `ai-log.md` (AI usage log)
- No npm workspaces: each folder is an independent npm package.

## User flow
species (capuchin / marmoset / chimp) → age → problems → goals → "building your plan" (Lottie) → paywall → Stripe Checkout → `/success`

## Architecture
- Browser reads content from Strapi (`GET /api/onboarding`, one custom endpoint) and POSTs `{ priceId, answers }` to the `checkout` Lambda Function URL → gets `{ url }` → redirect.
- Stripe calls the `stripe-webhook` Lambda on `checkout.session.completed`. **Only the webhook is the source of truth for payment** — never `success_url`.
- Webhook verifies the signature, then creates a Jira issue (project `MONK`, label `stripe-<event.id>`) idempotently.

## Hard rules
- **No secrets in git.** `.env*` is gitignored. Secrets go `pulumi config set --secret` → SSM `SecureString`; Lambda env vars hold only the **parameter name**; Lambda reads SSM once per cold start and caches.
- **SSM Parameter Store, not Secrets Manager** (free; deliberate trade-off).
- **Function URLs, not API Gateway** (deliberate trade-off). CORS only for `http://localhost:5173` (+ prod domain later).
- `checkout` validates `priceId` against an allow-list.
- Webhook: verify signature on the **raw body** (base64-decode if `isBase64Encoded`), **no `JSON.parse` before verification**, 400 on bad signature, reply 2xx fast.
- Jira REST v3: `description` must be ADF, not a string. Idempotency via JQL search for label `stripe-<event.id>`.
- Structured JSON logs (`{ level, msg, ... }`), never log keys or user emails. LogGroups `retentionInDays: 7`.
- Explicit `aws.lambda.Function` + esbuild build, not `CallbackFunction`.
- **Strapi 5, not v4**: no `data.attributes`, `documentId`, Document Service API (not Entity Service); use Document Service middleware, not lifecycle hooks. Draft & Publish: REST returns published only. Public role needs `find`/`findOne`.
- `VITE_*` vars are public (bundled) — never secrets.
- Stripe Test mode only. AWS: work account `ma`, region `eu-north-1`, CLI profile `monkey` (details in spec Step 0). Never use root.
- Frontend: feature folders (`features/quiz|paywall|success`, `shared/api|ui`), design tokens in `tokens.css`, mobile-first 375px, a11y (radio/checkbox groups, focus to question title on step change, `prefers-reduced-motion`), Lottie via `React.lazy`, Zustand with `persist` + selectors.
- Don't copy Woofz texts/illustrations/brand.
- Out of scope: Gatsby (overview only), PayPal (optional).

## Working agreements (for Claude)
- Claude owns the project as tech lead: writes plans in `docs/plans/`, delegates to subagents in parallel, reviews their output.
- After every iteration: update `overview.md` (gitignored: steps, decisions, interview notes) and `docs/ai-log.md` (prompt, model, outcome, what the subagent got wrong).
- Ask the user before deploying, spending money, or touching external accounts (AWS, Stripe, Jira, GitHub push).
- Tests: Vitest.
