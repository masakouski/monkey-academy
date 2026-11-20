# AI Log

How AI was used to build Monkey Academy. Orchestrator: Claude Code (Claude Opus 5.5, `claude-opus-5-5`) acting as tech lead; implementation delegated to subagents with written plans in `docs/plans/`. Every subagent result is reviewed before acceptance.

| # | Date | Task | Agent / model | Prompt (summary → plan file) | Result | What the AI got wrong / fixes |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 2026-11-20 | Bootstrap docs: CLAUDE.md, contracts, wave-1 plans | Orchestrator · Opus 5.5 | User: "take ownership, create CLAUDE.md from spec, overview.md, plans for parallel subagents, ai-log" | ✅ | — |
| 1A | 2026-11-20 | Strapi CMS (`cms/`) | general-purpose subagent · Opus 5.5 (inherited) | → `docs/plans/wave-1a-cms.md` | ✅ (verified: tsc, gitignore, no v4 APIs) | Contract types duplicated in controller; opened admin in user's browser on first `develop`; minor plan deviations (single type has no `findOne`) |
| 1B | 2026-11-20 | Quiz + paywall (`web/`) | general-purpose subagent · Opus 5.5 (inherited) | → `docs/plans/wave-1b-web.md` | ✅ (verified: build, lint, 21 tests; live CMS shape == fixture) | Not checked in a real browser; TS 7 + oxlint from scaffold (version drift across packages); extra pinned dep `dotlottie-web` must track `dotlottie-react` |
| 1C | 2026-11-20 | `checkout` Lambda skeleton + Pulumi (`functions/`, `infra/`) | general-purpose subagent · Opus 5.5 (inherited) | → `docs/plans/wave-1c-functions-infra.md` | ✅ (verified by orchestrator: build, tsc, 6 tests) | Default `reservedConcurrency=5` may break on new accounts (quota 10); TS version split (functions TS 7, infra TS 5.9 because Pulumi needs <7) |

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
