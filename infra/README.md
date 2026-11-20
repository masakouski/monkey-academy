# infra — Pulumi (TypeScript)

Stack `dev`, region `eu-north-1`. Creates, per Lambda: IAM role (+ `AWSLambdaBasicExecutionRole`),
log group `/aws/lambda/<name>` with 7-day retention, inline `ssm:GetParameter` policy scoped to
the exact parameter ARN, the function (`nodejs22.x`, arm64, ESM bundle), and a public Function URL.
The Stripe key lives in SSM Parameter Store as a `SecureString`; the Lambda env var holds only the
parameter **name**.

Code: `index.ts` (stack resources), `lambda.ts` (`createLambda()` — reused by `stripe-webhook` in wave 2).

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

# Secret: encrypted in Pulumi.dev.yaml + state, then written to SSM as SecureString
pulumi config set --secret stripeSecretKey sk_test_...

# Optional overrides (defaults shown)
# pulumi config set --path 'allowedOrigins[0]' http://localhost:5173
# pulumi config set reservedConcurrency 5     # use -1 on a new account with a concurrency limit of 10

# Build the Lambda bundle (infra zips functions/dist/checkout)
(cd ../functions && npm install && npm run build)

pulumi preview
pulumi up
```

## Check it

```sh
URL=$(pulumi stack output checkoutUrl)

curl -i -X POST "$URL" -H 'content-type: application/json' -d '{}'
# → 200 {"ok":true}

curl -i "$URL"
# → 405 {"error":"method_not_allowed"}

# CORS preflight (answered by the Function URL itself, not the handler)
curl -i -X OPTIONS "$URL" \
  -H 'Origin: http://localhost:5173' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type'

aws logs tail "$(pulumi stack output checkoutLogGroup)" --follow --region eu-north-1
```

## Redeploy after code changes

```sh
(cd ../functions && npm run build) && pulumi up
```

## Troubleshooting
- **`InvalidParameterValueException: ... decreases account's UnreservedConcurrentExecution below its minimum value of [10]`** —
  new accounts often have a total concurrency quota of 10. Run `pulumi config set reservedConcurrency -- -1`
  (no reservation), or request a quota increase (Service Quotas → Lambda → Concurrent executions).
- **`AccessDeniedException` from KMS when reading the parameter** — only happens with a customer-managed
  KMS key. Add `kms:Decrypt` on that key ARN to the role's inline policy in `lambda.ts`.
- **`index.mjs not found`** — run `npm run build` in `functions/` first.

## Tear down

```sh
pulumi destroy
pulumi stack rm dev
```
