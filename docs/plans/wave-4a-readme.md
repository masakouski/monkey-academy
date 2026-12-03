# Plan W4-A — Root README

**Context:** spec Step 6 "README". Read `CLAUDE.md`, `docs/contracts.md`, `docs/deploy-checklist.md`, `docs/ai-log.md`, `cms/README.md`, `web/README.md`, `infra/README.md`. Skim the code in every package so that every claim is true.
**Scope:** create `/README.md` only. Don't edit any other file. No commits.
**Privacy:** the README will be public. It must contain no email addresses, AWS account IDs, Jira site names or real keys. Don't read or quote `monkey-academy.md` or `overview.md`; both are private.

## Sections, in English
1. **Title and one-line pitch.** Add a placeholder line for the demo link and GIF: `> Live demo: _coming soon_`.
2. **What it does.** The user flow, and that a paid checkout creates a Jira task.
3. **Architecture.** A Mermaid diagram (browser, Strapi, `checkout` Lambda, Stripe, `stripe-webhook` Lambda, DynamoDB, Jira, SSM, CloudWatch) plus 3–4 sentences. Make it clear that the webhook, not `success_url`, is the source of truth.
4. **Tech stack table.** Columns: part, tools, folder.
5. **Repo layout.** Short tree with one line per folder, including `docs/`.
6. **Run locally.** Prerequisites (Node 22/24 LTS, npm). Then cms (seed and `--no-open`), web (fixture vs cms mode, env vars), and functions tests. Link `infra/README.md` and `docs/deploy-checklist.md` for deployment rather than repeating them.
7. **Decisions and trade-offs.** This is the most important section. For each item, give the choice, the alternative, and why, in 2–4 lines:
   - Function URL vs API Gateway
   - SSM Parameter Store vs Secrets Manager
   - Hosted Stripe Checkout vs embedded/custom
   - Webhook as the source of truth; raw-body signature check
   - DynamoDB conditional-put idempotency vs Jira label search (eventual consistency), with stale-lock reclaim and release on failure
   - Paid-only processing
   - Zustand (`persist` + selectors) vs Redux Toolkit
   - Plain fetch vs TanStack Query
   - Contract-first, independent npm packages instead of workspaces
   - Strapi 5 Document Service middleware vs lifecycle hooks
   - Explicit esbuild with `.mjs` vs Pulumi `CallbackFunction`
   - Build-time content (planned) vs hosted Strapi
8. **Known limitations.** No handling for `no_payment_required` or async payments. Strapi isn't hosted. Lambda bundles aren't minified. The Lottie asset is a placeholder.
9. **Testing.** What's covered and the commands to run it. Count the tests by running vitest in `functions/` and `web/` and use the real numbers.
10. **How this was built with AI.** 4–6 lines: the orchestrator writes plans and contracts, parallel subagents each own their own files, and the orchestrator reviews everything and re-runs tests. Include one example of a cross-track bug caught in review (the Stripe timeout vs Lambda timeout). Link `docs/ai-log.md` and `docs/plans/`.
11. **What I'd do next.** CI (GitHub Actions running tests and `pulumi preview`), frontend deploy, A/B testing the paywall, embedded Checkout, Zendesk, observability alarms.

## Style
Concise and scannable: aim for about 150–250 lines. No marketing fluff and no emojis in headings. Every command must actually exist in the package.json scripts; check them.

## Report back
The README outline, any claims you couldn't verify, and the test counts you used.
