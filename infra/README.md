# infra — Pulumi (TypeScript)

Stack `dev`, region `eu-north-1`. Two Lambdas — `checkout` (browser → Stripe Checkout) and
`stripe-webhook` (Stripe → Jira). Per Lambda: IAM role (+ `AWSLambdaBasicExecutionRole`),
log group `/aws/lambda/<name>` with 7-day retention, inline `ssm:GetParameter` policy scoped to
the exact parameter ARNs it needs, the function (`nodejs22.x`, arm64, ESM bundle), and a public
Function URL (CORS for `checkout` only; the webhook is server-to-server).

Secrets (Stripe key, webhook signing secret, Jira email + API token) live in SSM Parameter Store as
`SecureString`s under `/monkey-academy/<stack>/…`; Lambda env vars hold only the parameter **names**.

| SSM parameter | Pulumi config key | Read by |
|---|---|---|
| `/monkey-academy/<stack>/stripe-secret-key` | `stripeSecretKey` | checkout, stripe-webhook |
| `/monkey-academy/<stack>/stripe-webhook-secret` | `stripeWebhookSecret` | stripe-webhook |
| `/monkey-academy/<stack>/jira-email` | `jiraEmail` | stripe-webhook |
| `/monkey-academy/<stack>/jira-api-token` | `jiraApiToken` | stripe-webhook |

Code: `index.ts` (stack resources + config), `lambda.ts` (`createLambda()`), `secrets.ts`
(`secureParameter()`: secret config → SSM SecureString).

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
pulumi config set jiraBaseUrl https://<your-site>.atlassian.net

# Optional overrides (defaults shown)
# pulumi config set webUrl http://localhost:5173           # base for Stripe success_url / cancel_url
# pulumi config set jiraProjectKey MONK
# pulumi config set jiraExtraLabels demo                   # comma-separated; default: none
# pulumi config set --path 'allowedOrigins[0]' http://localhost:5173
# pulumi config set reservedConcurrency 5                  # checkout only; default -1 (no reservation)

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
for other event types, `400` on a bad signature, `500` when Jira fails (Stripe retries).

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
`jira.duplicate`, `jira.created`, `jira.error`. No tokens, emails or raw bodies are logged.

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
- **`Missing required configuration variable`** — set `allowedPriceIds`, `jiraBaseUrl` and all four
  secrets (see First deploy).

## Tear down

```sh
pulumi destroy
pulumi stack rm dev
```
