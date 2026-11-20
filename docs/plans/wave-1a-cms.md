# Plan W1-A — Strapi CMS (`cms/`)

**Spec:** `monkey-academy.md` Step 1. **Contract:** `docs/contracts.md` (`GET /api/onboarding`). Read `CLAUDE.md` first.
**Scope:** only files inside `cms/`. Do not touch other folders, do not git commit.

## Tasks
1. Scaffold non-interactively: `npx create-strapi@latest cms --typescript --dbclient=sqlite --skip-cloud --no-example --no-git-init --use-npm --install --no-run` (adjust flags if CLI rejects them; never pick Strapi Cloud). Strapi **5**.
2. Content types as schema files (not via admin UI):
   - component `quiz.option`: `label` (string, required), `value` (uid), `emoji` (string)
   - collection `question`: `title`, `order` (integer), `kind` (enum `single|multi`), `options` (repeatable `quiz.option`)
   - collection `plan`: `name`, `priceLabel`, `period` (enum `month|year`), `stripePriceId` (string), `highlighted` (boolean), `features` (json)
   - single type `onboarding-copy`: fields per `OnboardingCopy` in contracts
   - Draft & Publish enabled (default).
3. Custom endpoint `GET /api/onboarding` (custom route + controller under `src/api/onboarding`) returning exactly `OnboardingResponse`. Use Document Service API with `status: 'published'`, questions `populate: ['options'], sort: 'order:asc'`. Strip Strapi internals (`id`, `createdAt`, `publishedAt`, ...) not in the contract. Route must be public (`config: { auth: false }`).
4. Document Service middleware (registered in `src/index.ts` `register()`) rejecting create/update of `api::plan.plan` when `stripePriceId` doesn't start with `price_`.
5. Public permissions: in `bootstrap()`, idempotently grant Public role `find`/`findOne` on `question`, `plan`, `onboarding-copy`.
6. Seed: idempotent seed in `bootstrap()` (only when DB is empty, gated by env `SEED=true`) creating + **publishing** 4 questions (species/age/problems/goals, funny monkey options with emoji), 2 plans (month `$9.99`, year `$59.99` highlighted) with placeholder `price_REPLACE_MONTH` / `price_REPLACE_YEAR`, and copy texts. Original copy, nothing from Woofz.
7. CORS: `config/middlewares.ts` → `strapi::cors` origin `['http://localhost:5173']`.
8. `cms/requests.http` with sample requests (`/api/onboarding`, `/api/questions?populate=options&sort=order:asc`).
9. `cms/.env.example` (no real secrets).

## Done when
- `npm run build` passes.
- Start with `SEED=true npm run develop` (background, then stop), and `curl localhost:1337/api/onboarding` returns contract-shaped JSON with 4 questions and 2 plans. Paste the curl output in your report.
- `npm run strapi routes:list` shows `/api/onboarding`.

## Report back
Files created, exact commands run, verification output, any deviation from this plan or the contract, anything you were unsure about (esp. Strapi v4 vs v5 APIs).
