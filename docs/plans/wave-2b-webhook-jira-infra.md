# Plan W2-B — `stripe-webhook` Lambda, Jira automation, infra for both Lambdas

**Spec:** `monkey-academy.md` Step 5 (+ Step 3 infra). **Contract:** `docs/contracts.md` (webhook → Jira). Read `CLAUDE.md` first.
**Scope:** `functions/src/stripe-webhook/**`, `functions/src/shared/jira.ts` (+ test), `functions/scripts/build.mjs` (add handler), `infra/**`. **Do NOT edit** `functions/src/checkout/**` or `web/**` — another agent owns them. You may add new files to `functions/src/shared/` but don't change existing helpers' signatures. `stripe` is already installed. No commits, no pulumi, no AWS/Stripe/Jira network calls.

## Tasks — functions
1. `src/stripe-webhook/index.ts`:
   - raw body: `isBase64Encoded` → decode; **no JSON.parse before verification**.
   - `stripe.webhooks.constructEvent(rawBody, headers['stripe-signature'], whsec)`; failure → log warn + 400.
   - only `checkout.session.completed` is processed; other events → 200 `{ ignored: true }`.
   - secrets via `getSecret`: `STRIPE_SECRET_PARAM`, `STRIPE_WEBHOOK_SECRET_PARAM`, `JIRA_EMAIL_PARAM`, `JIRA_TOKEN_PARAM`; non-secret env `JIRA_BASE_URL`, `JIRA_PROJECT_KEY` (MONK), `JIRA_EXTRA_LABELS` (optional, comma-separated, e.g. `demo`).
   - idempotency: search Jira for label `stripe-<event.id>` first; if found → 200 `{ duplicate: true }`.
   - create issue; return 200 `{ issueKey }`. Jira failure → log error + 500 (so Stripe retries).
   - structured logs `webhook.received`, `webhook.bad_signature`, `jira.duplicate`, `jira.created`, `jira.error` with `eventId`; never log tokens, emails, raw body.
2. `src/shared/jira.ts`: `createJiraClient({ baseUrl, email, token, fetch? })` with `findIssueByLabel(label)` (use `POST /rest/api/3/search/jql` — the old `/search` is deprecated; verify against Atlassian docs if you can, otherwise note it) and `createIssue({ projectKey, summary, labels, description })`. Basic auth `base64(email:token)`. `description` built as **ADF** (doc → paragraph → text) with species/age/problems/goals.
3. `build.mjs`: add `stripe-webhook`.
4. Vitest (mock Stripe signature by using `stripe.webhooks.generateTestHeaderString` with a fake secret, mock `fetch` and `getSecret`): bad signature → 400; base64 body verified OK; non-target event ignored; duplicate → no create; happy path creates issue with correct summary/labels/ADF; Jira 500 → 500.

## Tasks — infra
1. Generalise secrets: helper to create SSM `SecureString` params under `/monkey-academy/<stack>/…` from Pulumi secret config: `stripeSecretKey`, `stripeWebhookSecret`, `jiraEmail`, `jiraApiToken`.
2. `checkout` Lambda: add env `ALLOWED_PRICE_IDS` (config `allowedPriceIds`, string[] → comma-joined, required) and `WEB_URL` (config `webUrl`, default `http://localhost:5173`).
3. New `stripe-webhook` Lambda via `createLambda` with its own Function URL, **no CORS** (server-to-server), read access only to its 4 params; env per above; config `jiraBaseUrl` (required), `jiraProjectKey` (default `MONK`), `jiraExtraLabels` (default empty).
4. Reserved concurrency: change default to **unset** (`-1`), keep config `reservedConcurrency` to opt in (new accounts' quota issue).
5. Export `stripeWebhookUrl`, `stripeWebhookLogGroup`.
6. Update `infra/README.md`: all new `pulumi config set` commands, Stripe Dashboard webhook registration (`checkout.session.completed` → `stripeWebhookUrl`), `stripe listen`/`stripe trigger` local test, Logs Insights query from the spec.
7. Re-run the `pulumi.runtime.setMocks` sanity check in scratchpad (as in wave 1) and report resource count/inputs.

## Done when
`functions`: build (both bundles exist), tsc, vitest pass. `infra`: `npx tsc --noEmit` passes, mock run OK.

## Report back
Files, commands + output, Jira API endpoint choice + source, deviations, doubts.
