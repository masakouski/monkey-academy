# infra — Pulumi (TypeScript)

Stack `dev`, region `eu-north-1`. Two Lambdas — `checkout` (browser → Stripe Checkout) and
`stripe-webhook` (Stripe → Jira). Per Lambda: IAM role (+ `AWSLambdaBasicExecutionRole`),
log group `/aws/lambda/<name>` with 7-day retention, inline `ssm:GetParameter` policy scoped to
the exact parameter ARNs it needs, the function (`nodejs22.x`, arm64, ESM bundle), and a public
Function URL (CORS for `checkout` only; the webhook is server-to-server).

`stripe-webhook` also gets a DynamoDB table `monkey-academy-<stack>-processed-events` (on-demand,
partition key `eventId`, TTL on `expiresAt`, no PITR) used as its idempotency lock, and an inline
policy `stripe-webhook-extra` allowing only `dynamodb:PutItem/GetItem/UpdateItem/DeleteItem` on that
table's ARN. See "Idempotency" below.

Secrets (Stripe key, webhook signing secret, Jira email + API token) live in SSM Parameter Store as
`SecureString`s under `/monkey-academy/<stack>/…`; Lambda env vars hold only the parameter **names**.

| SSM parameter | Pulumi config key | Read by |
|---|---|---|
| `/monkey-academy/<stack>/stripe-secret-key` | `stripeSecretKey` | checkout |
| `/monkey-academy/<stack>/stripe-webhook-secret` | `stripeWebhookSecret` | stripe-webhook |
| `/monkey-academy/<stack>/jira-email` | `jiraEmail` | stripe-webhook |
| `/monkey-academy/<stack>/jira-api-token` | `jiraApiToken` | stripe-webhook |

The webhook never calls the Stripe API — it only verifies signatures with the signing secret
(static `Stripe.webhooks.constructEvent`), so it has no access to the Stripe secret key.

Code: `index.ts` (stack resources + config), `lambda.ts` (`createLambda()`, with optional
`policyStatements` for extra inline IAM), `secrets.ts` (`secureParameter()`: secret config → SSM SecureString).

## Prerequisites
- Pulumi CLI (`brew install pulumi/tap/pulumi`), Node 22+
- AWS CLI profile `monkey` (IAM user in the `ma` account — never root)

```sh
export AWS_PROFILE=monkey
```

## First deploy

```sh
cd infra
npm install

pulumi login                      # Pulumi Cloud (free) — or `pulumi login --local`
pulumi stack init dev

# Secrets: encrypted in Pulumi.dev.yaml + state, then written to SSM as SecureString.
# Tip: omit the value to be prompted for it (keeps it out of shell history).
pulumi config set --secret stripeSecretKey sk_test_...
pulumi config set --secret stripeWebhookSecret whsec_...   # see "Register the Stripe webhook" below
pulumi config set --secret jiraEmail you@example.com
pulumi config set --secret jiraApiToken                    # https://id.atlassian.com/manage-profile/security/api-tokens

# Required plain config
pulumi config set --path 'allowedPriceIds[0]' price_...    # monthly plan (Stripe Dashboard, Test mode)
pulumi config set --path 'allowedPriceIds[1]' price_...    # yearly plan
pulumi config set --secret jiraBaseUrl https://<your-site>.atlassian.net

# Optional overrides (defaults shown)
# pulumi config set webUrl http://localhost:5173           # fallback base for Stripe success_url / cancel_url
# pulumi config set jiraProjectKey MONK
# pulumi config set jiraExtraLabels demo                   # comma-separated; default: none
# pulumi config set --path 'allowedOrigins[0]' http://localhost:5173
# pulumi config set reservedConcurrency 5                  # checkout only; default -1 (no reservation)
# allowedOrigins is used twice: as the Function URL CORS list, and as ALLOWED_ORIGINS for checkout.
# When a request's Origin is in that list, Stripe returns the user to that origin; otherwise to webUrl.

# Build both Lambda bundles (infra zips functions/dist/checkout and functions/dist/stripe-webhook)
(cd ../functions && npm install && npm run build)

pulumi preview
pulumi up
```

## Check it

```sh
URL=$(pulumi stack output checkoutUrl)

curl -i -X POST "$URL" -H 'content-type: application/json' -d '{}'
# → 400 {"error":"invalid_request"}

curl -i -X POST "$URL" -H 'content-type: application/json' \
  -d '{"priceId":"price_...","answers":{"1":["capuchin"],"2":["1-3"],"3":["screams"],"4":["calm"]}}'
# → 200 {"url":"https://checkout.stripe.com/..."}   (priceId must be in allowedPriceIds)

curl -i "$URL"
# → 405 {"error":"method_not_allowed"}

# CORS preflight (answered by the Function URL itself, not the handler)
curl -i -X OPTIONS "$URL" \
  -H 'Origin: http://localhost:5173' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type'

aws logs tail "$(pulumi stack output checkoutLogGroup)" --follow --region eu-north-1
```

## Register the Stripe webhook

The signing secret depends on how events are delivered — Dashboard endpoint and `stripe listen`
each have their own `whsec_...`. Whichever you use, put its secret into `stripeWebhookSecret` and
`pulumi up` again (the Lambda caches SSM values per cold start; `pulumi up` changing the parameter
doesn't restart warm instances — see Troubleshooting).

**Dashboard endpoint (the real path):**
1. `pulumi stack output stripeWebhookUrl`
2. Stripe Dashboard (Test mode) → Developers → Webhooks → **Add endpoint**: URL = `stripeWebhookUrl`,
   events: `checkout.session.completed` only.
3. Reveal the endpoint's signing secret → `pulumi config set --secret stripeWebhookSecret whsec_...` → `pulumi up`.

**Local testing with the Stripe CLI** (forwards events from your Test-mode account to the deployed Lambda):

```sh
stripe login
stripe listen --events checkout.session.completed --forward-to "$(pulumi stack output stripeWebhookUrl)"
# prints "Your webhook signing secret is whsec_..." — set it as stripeWebhookSecret + pulumi up,
# or keep the Dashboard secret and test via the Dashboard endpoint instead.

# in another terminal
stripe trigger checkout.session.completed
# → the fixture has no metadata, so the Jira issue reads "New subscriber: unknown, goals: unknown".
#   A full quiz → paywall → test card (4242 4242 4242 4242) run fills in species/goals.
```

Expected responses (visible in `stripe listen` output and the Dashboard): `200 {"issueKey":"MONK-…"}`,
`200 {"duplicate":true,…}` on re-delivery (`stripe events resend evt_...`), `200 {"ignored":true}`
for other event types, `200 {"ignored":"not_paid"}` when `payment_status` isn't `paid`, `409` while
another delivery of the same event is being processed, `400` on a bad signature, `500` when Jira or
DynamoDB fails (Stripe retries).

> If `stripe trigger checkout.session.completed` returns `ignored: not_paid`, check the session's
> `payment_status` in the Dashboard — only `paid` sessions create a Jira issue.

## Idempotency

Stripe delivers at least once, so the same `event.id` can arrive several times, even concurrently.
The webhook takes a per-event lock in the `processed-events` table before touching Jira:

1. **claim** — conditional `PutItem` `{ eventId, status: processing, lockedAt, expiresAt }` that
   succeeds if the item doesn't exist *or* is a `processing` lock older than 5 minutes (abandoned,
   e.g. a timed-out invocation). If the condition fails it reads the item:
   `done` → `200 {"duplicate":true,"issueKey":…}`; still `processing` → `409` (Stripe retries later).
2. **Jira** — label search for `stripe-<event.id>` (secondary guard), then create the issue if none.
3. **complete** — `UpdateItem` `status = done, issueKey`.
4. On a Jira error the lock is **released** (`DeleteItem` if still `processing`) and the webhook
   returns 500, so Stripe's retry can claim it immediately. If marking `done` fails after the issue
   was created, the lock stays `processing`, goes stale after 5 minutes, and the retry finds the
   issue via the label search.

Items expire 30 days after the claim (DynamoDB TTL deletes them lazily, usually within a few days).

```sh
aws dynamodb get-item --region eu-north-1 \
  --table-name "$(pulumi stack output processedEventsTable)" \
  --key '{"eventId":{"S":"evt_..."}}'
```

Check the signature check rejects forged requests:

```sh
curl -i -X POST "$(pulumi stack output stripeWebhookUrl)" -H 'stripe-signature: t=1,v1=bad' -d '{}'
# → 400 {"error":"invalid_signature"}
```

## Logs

```sh
aws logs tail "$(pulumi stack output stripeWebhookLogGroup)" --follow --region eu-north-1
```

Log lines are JSON (`level`, `msg`, `eventId`, `issueKey`, …): `webhook.received`, `webhook.bad_signature`,
`webhook.not_paid`, `webhook.duplicate` (DynamoDB says done), `webhook.in_progress` (409),
`jira.duplicate` (label search found the issue), `jira.created`, `jira.error`, `idempotency.error`
(`op`: `claim` | `complete` | `release`). No tokens, emails or raw bodies are logged.

CloudWatch → Logs Insights → select the `stripe-webhook` log group:

```
fields @timestamp, msg, eventId
| filter level = 'error'
| sort @timestamp desc
```

To rehearse the "monitor application logs" story: set a wrong `jiraApiToken`, `pulumi up`, force a cold
start (see Troubleshooting), `stripe trigger checkout.session.completed`, then find the `jira.error`
line (status 401) with the query above. Stripe keeps retrying; restore the token and the retry succeeds.

## Redeploy after code changes

```sh
(cd ../functions && npm run build) && pulumi up
```

## CI: pulumi preview from GitHub Actions

`.github/workflows/ci.yml` runs `pulumi preview` on `main` and same-repo PRs. One-time setup:

```sh
pulumi config set githubOidcSubPrefix "$(gh api repos/<owner>/<repo>/actions/oidc/customization/sub -q .sub_claim_prefix)"
pulumi up
gh secret set PULUMI_ACCESS_TOKEN
gh variable set AWS_CI_ROLE_ARN --body "$(pulumi stack output ciRoleArn)"
```

- `githubOidcSubPrefix` makes Pulumi create the GitHub OIDC provider and the `<prefix>-ci-preview` role. Trust: `<prefix>:pull_request` and `<prefix>:ref:refs/heads/main`. New repos use **immutable subjects** (`repo:owner@<id>/name@<id>`), so a hand-written `repo:owner/name` pattern fails with `Not authorized to perform sts:AssumeRoleWithWebIdentity`. Read the prefix from the API, as above.
- The role has one inline policy: `dynamodb:DescribeTable` on the `processed-events` table. `pulumi preview` compares the program with the stored state, and the DynamoDB table is the only resource whose diff calls AWS (`AccessDeniedException` on `DescribeTable` otherwise). Add scoped reads if you add `--refresh` or `aws.get*` calls.
- `PULUMI_ACCESS_TOKEN`: app.pulumi.com → Personal access tokens. `gh secret set` prompts for it, so the token doesn't end up in shell history.
- Until the secret and the variable exist, the preview step is skipped with a notice and the rest of CI still runs.
- Stack name defaults to `dev` in your default Pulumi org. Override with the `PULUMI_STACK` repository variable (e.g. `org/monkey-academy/dev`).

## Troubleshooting
- **`InvalidParameterValueException: ... decreases account's UnreservedConcurrentExecution below its minimum value of [10]`** —
  you opted into `reservedConcurrency` on an account with a total concurrency quota of 10. Run
  `pulumi config rm reservedConcurrency` (default: no reservation), or request a quota increase
  (Service Quotas → Lambda → Concurrent executions).
- **`AccessDeniedException` from KMS when reading the parameter** — only happens with a customer-managed
  KMS key. Add `kms:Decrypt` on that key ARN to the role's inline policy in `lambda.ts`.
- **`index.mjs not found`** — run `npm run build` in `functions/` first.
- **Changed a secret but the Lambda still uses the old one** — values are cached per execution
  environment. Force fresh cold starts, e.g.
  `aws lambda update-function-configuration --function-name "$(pulumi stack output stripeWebhookFunctionName)" --description "rotated $(date +%s)" --region eu-north-1`.
- **Webhook always returns 400** — `stripeWebhookSecret` doesn't match the delivery path
  (Dashboard endpoint vs `stripe listen` have different `whsec_...`).
- **Jira 400 on create** — the `MONK` project must exist with a `Task` issue type and the Labels field
  on its create screen; the API token's user needs *Create issues* and *Browse projects*.
- **Webhook returns 409 for a long time** — a `processing` lock is held. It goes stale after 5 minutes;
  Stripe's next retry re-claims it. To unblock by hand, delete the item (see "Idempotency").
- **`idempotency.error` with `AccessDeniedException`** — the role's `stripe-webhook-extra` policy or
  `PROCESSED_EVENTS_TABLE` doesn't match the table; run `pulumi up`.
- **`Missing required configuration variable`** — set `allowedPriceIds`, `jiraBaseUrl` and all four
  secrets (see First deploy).

## Tear down

```sh
pulumi destroy
pulumi stack rm dev
```
