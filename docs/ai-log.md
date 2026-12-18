# AI Log

How AI was used to build Monkey Academy. Orchestrator: Claude Code (Claude Opus 5.5, `claude-opus-5-5`) acting as tech lead; implementation delegated to subagents with written plans in `docs/plans/`. Every subagent result is reviewed before acceptance.

| # | Date | Task | Agent / model | Prompt (summary → plan file) | Result | What the AI got wrong / fixes |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 2026-11-20 | Bootstrap docs: CLAUDE.md, contracts, wave-1 plans | Orchestrator · Opus 5.5 | User: "take ownership, create CLAUDE.md from spec, overview.md, plans for parallel subagents, ai-log" | ✅ | — |
| 1A | 2026-11-20 | Strapi CMS (`cms/`) | general-purpose subagent · Opus 5.5 (inherited) | → `docs/plans/wave-1a-cms.md` | ✅ (verified: tsc, gitignore, no v4 APIs) | Contract types duplicated in controller; opened admin in user's browser on first `develop`; minor plan deviations (single type has no `findOne`) |
| 1B | 2026-11-20 | Quiz + paywall (`web/`) | general-purpose subagent · Opus 5.5 (inherited) | → `docs/plans/wave-1b-web.md` | ✅ (verified: build, lint, 21 tests; live CMS shape == fixture) | Not checked in a real browser; TS 7 + oxlint from scaffold (version drift across packages); extra pinned dep `dotlottie-web` must track `dotlottie-react` |
| 1C | 2026-11-20 | `checkout` Lambda skeleton + Pulumi (`functions/`, `infra/`) | general-purpose subagent · Opus 5.5 (inherited) | → `docs/plans/wave-1c-functions-infra.md` | ✅ (verified by orchestrator: build, tsc, 6 tests) | Default `reservedConcurrency=5` may break on new accounts (quota 10); TS version split (functions TS 7, infra TS 5.9 because Pulumi needs <7) |
| 2A | 2026-11-20 | Stripe Checkout in `checkout` + front wiring | general-purpose subagent · Opus 5.5 (inherited) | → `docs/plans/wave-2a-checkout-stripe.md` | ✅ (verified jointly: 62 fn tests, 31 web tests) | Stripe timeout 8s×(1 retry) > Lambda timeout 10s — cross-track mismatch (caught in review) |
| 2B | 2026-11-20 | `stripe-webhook` + Jira + infra for both Lambdas | general-purpose subagent · Opus 5.5 (inherited) | → `docs/plans/wave-2b-webhook-jira-infra.md` | ✅ (verified: build both bundles, tsc, 62 tests, infra tsc) | Followed plan literally and gave webhook the Stripe secret key it doesn't need; idempotency check can race (eventually-consistent search); Stripe CLI README commands written from memory |
| 2C | 2026-11-20 | Webhook hardening: DynamoDB idempotency, drop Stripe key, paid-only | general-purpose subagent · Opus 5.5 (inherited) | → `docs/plans/wave-2c-webhook-hardening.md` | ✅ (verified: 82 tests, both bundles, infra tsc; mock run 18 resources) | Kept webhook timeout 15s although own analysis showed it's tight (orchestrator raised to 20s); unsure whether `stripe trigger` fixture is `paid` |
| 3 | 2026-12-09 | First deploy + E2E (user runs account actions, orchestrator verifies) | Orchestrator · Opus 5.5 | User: "next steps on deploy" → `docs/deploy-checklist.md` | ✅ 19 resources; smoke tests; real 4242 checkout → Jira issue; resent event deduped | Gave zsh users commands with inline `#` comments (zsh treats them as args → `pulumi config set` printed help) |
| 5 | 2026-12-09 | CI: GitHub Actions per package + `pulumi preview` via OIDC | Orchestrator · Opus 5.5 | User: "let's do the CI first" → `docs/plans/wave-5-ci.md` | ✅ locally (all jobs' commands green; preview +2 resources) — first GitHub run pending | Local run exposed 3 web tests depending on `web/.env.local` (written by the orchestrator in wave 3) → pinned `test.env` in `vite.config.ts` |
| 4A | 2026-11-23 | Root README (architecture, run locally, decisions & trade-offs) | general-purpose subagent · Opus 5.5 (inherited) | → `docs/plans/wave-4a-readme.md` | ✅ after 4 orchestrator corrections | Overstated claims: "change funnel without a deploy" (contradicts build-time content plan), "exact bytes" (it's a UTF-8 string), TS 7 "for all others" (cms is TS 5), S3+CloudFront instead of planned Vercel/Netlify |
| 7 | 2026-12-18 | Funnel v2: new steps, info screen, email step, progress bar, swinging-monkey loader | 3 general-purpose subagents (A cms, B web, C functions) · Opus 5.5 (inherited) | User: progress bar, more steps, stats screen, email, vine animation → `docs/plans/wave-7-funnel-v2.md` | ✅ (verified: functions 154, web 101, cms/infra tsc, live Strapi == fixture shape, real DB upgraded) | Orchestrator's own fixture had stale age values; functions accepted 64-char names (contract says 20); CMS upgrade kept v1 titles, so no `{name}`; loading-page bar kept the gradient |
| 8 | 2026-12-18 | Fixes from the live test + empathy screen, gift box discount, 3 plans | 3 general-purpose subagents (A cms, B web, C functions+infra) · Opus 5.5 (inherited) | User: centre the progress bar, loading checklist spinners, focus ring, app-download page, empathy screen, gift box, 1/3/12-month plans → `docs/plans/wave-8-fixes-gift-plans.md` | ✅ (verified: functions 190, web 141, cms/infra tsc, `pulumi preview` env diff, real DB upgraded) | Web moved focus to the gift CTA after a tap (visible ring, the same issue the user had just reported) → orchestrator limited it to keyboard opening |
| 9 | 2026-12-18 | Name capitalisation, chart after daily time, three gift boxes with a coupon animation | Orchestrator only (no subagents: small, tightly coupled change) · Opus 5.5 | User feedback after the wave-8 demo → `docs/plans/wave-9-polish.md` | ✅ (functions 191, web 140, frames reviewed at 375px, real DB upgraded) | — (my own first layout let the title jump when the result appeared; fixed by top-aligning the page and zooming from the box base) |

## Entries

### #0 — Bootstrap (orchestrator)
- **Prompt (user):** start from `monkey-academy.md`, create `CLAUDE.md` with main points, gitignored `overview.md` with steps/decisions/interview questions, write plans for parallel subagents, keep `docs/ai-log.md`.
- **Model:** Claude Opus 5.5 (orchestrator, no subagent).
- **Output:** `CLAUDE.md`, `.gitignore`, `docs/contracts.md`, `docs/plans/wave-1a-cms.md`, `wave-1b-web.md`, `wave-1c-functions-infra.md`.
- **Outcome:** ✅
- **Notes:** none yet.

### Wave 1 — dispatch prompt (same wrapper for A/B/C)
> Read CLAUDE.md, docs/contracts.md, then your plan file and execute it fully. Only touch your folder(s) — other agents work in parallel. No git commits, no external accounts. [Track-specific warnings: A — Strapi 5 not v4; B — non-interactive scaffold, no third-party assets, original copy; C — no pulumi/AWS calls, verify @pulumi/aws APIs from installed types.] Final message = report: files, commands + output, deviations, doubts.

### #1C — `checkout` skeleton + Pulumi (subagent)
- **Model:** general-purpose subagent, Opus 5.5 (inherited). ~77k tokens, 27 tool calls, ~4 min.
- **Outcome:** ✅ accepted. Orchestrator re-ran `npm run build`, `tsc --noEmit` (both packages), `vitest` (6/6).
- **Good:** chose `.mjs` output so the zip is ESM without a package.json; `createRequire` banner for CJS deps (pre-empts a Stripe bundling bug); verified `FunctionUrl` permissions from installed type docs instead of memory; ran infra under `pulumi.runtime.setMocks` to check resource inputs.
- **Wrong / risky:** `reservedConcurrency` default 5 can be rejected on a fresh account (unreserved concurrency must stay ≥ 10); npm installed TypeScript 7 in `functions/` by default — fine there, but infra had to pin 5.9 (Pulumi peer dep `<7`). Not yet validated against real AWS.
- **Deviations accepted:** `createLambda` moved to `infra/lambda.ts`; bundle at `functions/dist/<name>/index.mjs` (spec said `functions/checkout/dist/index.js`).

### #1A — Strapi CMS (subagent)
- **Model:** general-purpose subagent, Opus 5.5 (inherited). ~73k tokens, 24 tool calls, ~5.5 min.
- **Outcome:** ✅ accepted. Orchestrator re-ran `tsc`, confirmed `.env`/`.tmp`/`dist` ignored, grepped for v4 APIs (`entityService`, `data.attributes`, lifecycles) — none.
- **Good:** Strapi 5.63 with Document Service API only; idempotent seed + permissions; tested the price middleware via `strapi console` (rejects `prod_123`, missing, `bad`); verified CORS rejects foreign origins; spotted that single types have no `findOne` (plan was wrong, not the agent).
- **Wrong / risky:** first `npm run develop` auto-opened the admin page in the user's browser (side effect outside the sandbox — should have used `--no-open`); contract TS types copy-pasted into the controller (drift risk vs `web/`); didn't test admin "Publish" path through the middleware; left 30 npm-audit warnings from the scaffold.
- **Plan error (mine):** asked for `findOne` on a single type — doesn't exist in Strapi.

### #1B — Quiz + paywall (subagent)
- **Model:** general-purpose subagent, Opus 5.5 (inherited). ~104k tokens, 36 tool calls, ~7 min.
- **Outcome:** ✅ accepted. Orchestrator re-ran build/lint/vitest (21/21) and an **integration check**: started Strapi, fetched `/api/onboarding` with `Origin: http://localhost:5173` → 200 + correct CORS header; recursive key/type shape of CMS response equals the web fixture.
- **Good:** proved oxlint actually scans `src` (planted a `debugger;`); self-hosted Lottie WASM instead of runtime CDN fetch; native fieldset/legend radio/checkbox a11y; focus management tested; rejects non-https checkout URLs.
- **Wrong / risky:** no real-browser check (Lottie fallback path and 375px layout unverified by eye); scope creep beyond plan (extra tests, redirect guards — acceptable); oxlint config lacks exhaustive-deps; adds a version-coupled pin (`@lottiefiles/dotlottie-web@0.83.2`).

### Wave 2 — dispatch notes
- Orchestrator pre-installed `stripe@23` in `functions/` so the two parallel agents never write the same `package.json`/lockfile.
- Explicit file ownership in each plan: A = `functions/src/checkout/**` + web checkout; B = `stripe-webhook/**`, `shared/jira.ts`, `build.mjs`, `infra/**`.
- Prompt wrapper same as wave 1 + "use installed stripe/@pulumi/aws types as source of truth"; B allowed to read Atlassian docs for the Jira search endpoint.

### #2A — Stripe Checkout (subagent)
- **Model:** general-purpose subagent, Opus 5.5 (inherited). ~90k tokens, 27 tool calls, ~3.5 min.
- **Outcome:** ✅ reported (51 functions tests incl. B's, 31 web tests). Orchestrator verification deferred until 2B finishes (shared `functions/` tree).
- **Good:** allow-list checked before SSM/Stripe are touched; logs only Stripe error metadata (no message/PII); caught a prototype-key bug in web error mapping (`{error:"toString"}`); typed params from installed `stripe@23`.
- **Wrong / risky:** set Stripe client `timeout: 8000, maxNetworkRetries: 1` without checking infra's Lambda timeout (10 s) → worst case ~16 s > 10 s, Lambda would time out instead of returning a clean 500. Agent flagged it itself, but the plan (mine) didn't give a timeout budget — **plan gap**.

### #2B — Webhook + Jira + infra (subagent)
- **Model:** general-purpose subagent, Opus 5.5 (inherited). ~111k tokens, 38 tool calls, ~6 min.
- **Outcome:** ✅ accepted. Orchestrator re-ran all packages: functions build (2 bundles), tsc, vitest 62/62; infra tsc; web lint/build/vitest 31/31.
- **Good:** verified the Jira endpoint from Atlassian's OpenAPI JSON (`/rest/api/3/search` deprecated → `POST /rest/api/3/search/jql`); bounded JQL by project; ADF builder handles empty text nodes; tests sign real Stripe headers with a fake whsec; kept wave-1 Pulumi URN stable for `stripe-secret-key`; mock run: 16 resources, least-privilege SSM ARNs.
- **Wrong / risky:** webhook reads the Stripe secret key although `Stripe.webhooks.constructEvent` is static (plan's fault, agent flagged it); no `payment_status` check; idempotency via Jira search is eventually consistent → possible duplicate under fast retries; README Stripe CLI commands unverified.

### Orchestrator integration fix (after wave 2)
- Cross-track bug: A's Stripe client (8 s timeout + 1 retry) vs checkout Lambda timeout 10 s. Fixed: Stripe timeout 5 s, checkout Lambda `timeout: 15`. Re-ran tsc + tests ✅.
- Lesson for plans: give agents explicit **cross-component budgets** (timeouts, sizes) in the contract, not just shapes.

### #2C — Webhook hardening (subagent)
- **Model:** general-purpose subagent, Opus 5.5 (inherited). ~119k tokens, 36 tool calls, ~6 min.
- **Outcome:** ✅ accepted. Orchestrator re-ran build, tsc (both), vitest 82/82; confirmed the webhook no longer reads `STRIPE_SECRET_PARAM` (only checkout does).
- **Good:** confirmed static `Stripe.webhooks` in stripe@23 types; `complete` sets `expiresAt` with `if_not_exists` (item would otherwise never expire); in-memory fake table with a controllable clock tests stale-lock reclaim at exactly 5 min vs 5 min + 1 ms; proved tsc catches errors with a probe file; kept Pulumi URNs stable.
- **Wrong / risky:** left the webhook timeout at 15 s even though its own worst-case analysis said that was tight → orchestrator raised it to 20 s. Its mock script had a filter bug (it missed basic-execution attachments in the per-role listing). Mocks `DynamoDBClient.prototype.send`, which relies on SDK internals.
- **Orchestrator touch-ups:** webhook `timeout: 20`; stale bundle-size comment in `build.mjs`.

### #4A — Root README (subagent)
- **Model:** general-purpose subagent, Opus 5.5 (inherited). ~87k tokens, 13 tool calls, ~2 min.
- **Outcome:** ✅ accepted after edits. Real test counts (82 + 31), every command mapped to a package.json script, privacy grep clean (orchestrator re-ran it).
- **Good:** honest "could not verify" list; labelled unbuilt things as *planned*; Mermaid diagram covers all 9 components.
- **Wrong (fixed by orchestrator):** (1) "funnel can be changed without a deploy" contradicts the planned build-time content; (2) claimed the webhook verifies the "exact bytes", but `readBody` returns a UTF-8 string; (3) "others use TS 7.x", but `cms/` is on TS 5; (4) proposed S3 + CloudFront, while the project plans Vercel/Netlify. Pattern: **plausible generalisations that aren't checked against the code**. Docs need the same review rigour as code.

### #3 — First deploy (orchestrator + user)
- **Model:** Claude Opus 5.5 (orchestrator, no subagent). The user ran every command that creates resources or handles secrets; the orchestrator did read-only checks and verification.
- **Outcome:** ✅ `pulumi up` (19 resources). Smoke tests: `checkout` 400 on empty body and on a non-allow-listed price, CORS preflight OK, webhook 400 on bad signature. E2E: quiz → paywall → Stripe Checkout (4242) → `/success`; webhook logged `jira.created`, DynamoDB item `done`. `stripe events resend` → `webhook.duplicate` in 80 ms, no second issue.
- **Good:** registered the webhook with `stripe webhook_endpoints create … | jq -r .secret | pulumi config set --secret …`, so the signing secret never hit the screen or the chat.
- **Wrong:** inline `#` comments in copy-paste commands broke in zsh (`interactivecomments` is off by default). Fix: no inline comments in commands meant to be pasted.
- **Caught:** an Atlassian *organization* API key (Admin API) was created instead of a personal API token (`ATATT…`) that Jira REST basic auth needs.

### #5 — CI (orchestrator)
- **Model:** Claude Opus 5.5 (orchestrator, no subagent: one workflow file + one small infra module).
- **Outcome:** `.github/workflows/ci.yml` with jobs `web`, `functions`, `cms` (new `typecheck` script), `infra` (+ `pulumi preview`). `infra/github-oidc.ts`: GitHub OIDC provider + `ci-preview` role, created only when `githubRepo` is set.
- **Decision (later corrected, see below):** the CI role has **no IAM policies**. `pulumi preview` diffs against the Pulumi Cloud state and the program has no `aws.get*` invokes, so only `sts:GetCallerIdentity` is called. Preview runs only on `main` / same-repo PRs because the Pulumi token decrypts stack secrets.
- **Caught before push:** 3 web tests failed locally because the `web/.env.local` from wave 3 switched content to `cms`. CI would have been green (no `.env.local` there), hiding a flaky local setup. Fixed with `test.env` in `vite.config.ts`.
- **First GitHub runs failed (fixed):** (1) `npm ci` on Linux: lockfiles from npm 11.6 on macOS lacked the `@emnapi/*` optional peers of `@napi-rs/wasm-runtime` → regenerated with npm 12 (additions only). (2) OIDC trust pattern `repo:owner/name:*` was written from memory; the repo uses GitHub's **immutable subjects** (`repo:owner@id/name@id`) → prefix now read from `gh api …/oidc/customization/sub` into config `githubOidcSubPrefix`.
- **Wrong assumption, corrected by evidence:** "preview needs no AWS permissions" held for 20 of 21 resources. The DynamoDB table's diff calls `DescribeTable` → `AccessDenied` in CI → role gets that single action on that table.
- **Checked:** action major versions looked up from GitHub releases instead of written from memory (checkout v7, setup-node v7, configure-aws-credentials v6, pulumi/actions v7).


### #7 — Funnel v2 (orchestrator + 3 subagents)
- **Prompt (user, summarised):** single-colour progress bar where the current step is semi-transparent until done; more steps (sex, name, temperament, daily time); a stats screen with an animated chart and no progress bar; an email step to match payers with app users; a monkey swinging on vines on the loading screen. Email sending and a domain postponed.
- **Orchestrator first:** found that answers were keyed by question `order` in three places (checkout metadata, paywall summary, contract), so inserting a step would silently mislabel Stripe metadata. Rewrote the contract around question slugs and one ordered `steps` list, then updated the web types and fixture before dispatching, so the three tracks could run in parallel.
- **A — cms (~93k tokens, ~4 min):** slug/placeholder/`text` kind, `info-screen` type, email fields on the copy, a question guard middleware, `{ steps }` controller, new seed, and an idempotent `upgrade-v2` for the user's existing DB that never touches plans. Verified on a copy of the DB (sha1 of the real DB unchanged) and on an empty DB; a second start changed no rows. **Gap:** kept the v1 titles, so the upgraded DB had no `{name}` titles → orchestrator now replaces only titles that still equal the v1 seed text.
- **B — web (~182k tokens, ~12 min):** segmented-alpha progress bar, step engine, `{name}` titles, info chart (SVG, stroke-dashoffset), email step, `SwingingMonkey` (CSS keyframes) with a `HEAD /monkey.lottie` probe so the Lottie chunk loads only when the file exists, store migration v1→v2. Screenshots in headless Chrome. **Gaps:** the loading page's own bar kept the gradient (fixed by the orchestrator); 375 px and live animation smoothness not seen.
- **C — functions (~85k tokens, ~2.5 min):** slug keys, email/UUID/consent validation, `customer_email` + `client_reference_id`, metadata by slug, Jira description fields, a parameterised test that the email never reaches console output on 7 paths. **Gap (flagged by the agent itself):** the contract's 1–20 char name wasn't enforced server-side → orchestrator added it with 7 tests.
- **Orchestrator's own mistake:** the fixture kept `young`/`senior` age values while the contract says `youngster`/`elder`; caught by the CMS agent's report.
- **Integration:** upgraded the real local DB (backup taken first), `npm run content:pull` → 10 steps; the snapshot test that had been skipped now runs.

### #8 — Fixes, empathy screen, gift box, 3 plans (orchestrator + 3 subagents)
- **Prompt (user, summarised, after testing the live demo on a phone):** progress bar off-centre; loading checklist aligned with a spinner before each check; a focus ring on the title after the Stripe redirect; a "download the app" page; a "misbehaving is common" screen after Problems; a gift box before the paywall that grants a few percent off; 1/3/12-month plans with 3 months most popular; upsell only into the plan (backlog B4).
- **Orchestrator first:** found the off-centre cause (Back wider than the counter in a flex row); created the 3-month price and three `duration: once` coupons in the Stripe sandbox; updated the contract, types and fixture; set Pulumi config (`allowedPriceIds[2]`, `giftCoupons`; the first `--path` attempt produced quoted keys, fixed).
- **C — functions + infra (~83k tokens, ~2 min):** `giftTier` validation, `GIFT_COUPONS` allow-list → `discounts`, metadata, Jira line, infra env. Checked that `allow_promotion_codes` isn't set (it can't be combined with `discounts`). Flagged two contract gaps; the orchestrator added them.
- **A — cms (~86k tokens, ~4 min):** new fields, plan sort by billing length, idempotent `upgrade-v3`, which creates the quarter plan from `UPGRADE_QUARTER_PRICE_ID`, moves the highlight, never writes an existing `stripePriceId`, and refuses to re-publish a plan whose draft differs from live. Verified on DB copies (with, without the env, empty DB).
- **B — web (~183k tokens, ~10 min):** fixes first (3-column header measured centred at 375px, checklist, focus rule scoped to headings, `/app`), then the pictogram, plan pricing helpers, `/gift`, store v3. **Mistake:** after a tap it moved focus to the CTA, which draws the same ring the user had just complained about → the orchestrator kept the move only for keyboard activation (`event.detail === 0`).
- **Integration:** upgraded the real DB (backup first) → 11 steps, 3 plans, old price IDs unchanged; `content:pull`; `pulumi preview` shows only the env change (`ALLOWED_PRICE_IDS` + `GIFT_COUPONS`).

### #9 — Polish: name, chart position, three gift boxes (orchestrator alone)
- **Prompt (user):** capitalise the pet's name; move the "+15%" screen after the "how much time" question; three gift boxes, always 15%, zoom on the picked box and a "−15%" coupon coming out of it.
- **Why no subagents:** three small changes across the web, the cms upgrade and checkout. Briefing agents would have cost more than doing it.
- **Self-review:** the first screenshots showed the title jumping up when the result appeared and a gap under the closed boxes; fixed by top-aligning the page and scaling from the box base.
