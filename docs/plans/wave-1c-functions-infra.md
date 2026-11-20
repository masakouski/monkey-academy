# Plan W1-C — Lambda `checkout` skeleton + Pulumi (`functions/`, `infra/`)

**Spec:** `monkey-academy.md` Step 3. Read `CLAUDE.md` first.
**Scope:** only `functions/` and `infra/`. Do not git commit. **Do NOT run `pulumi up`/`preview`, do NOT call AWS** — Pulumi CLI is not installed and AWS creds aren't set up yet. Code + typecheck only.

## Tasks — `functions/` (one npm package)
1. `package.json` (type module), TypeScript strict, `esbuild`, `@types/aws-lambda`, `@aws-sdk/client-ssm`, `vitest`.
2. `src/shared/ssm.ts`: `getSecret(paramName)` — `GetParameter` with `WithDecryption: true`, module-level cache (once per cold start).
3. `src/shared/log.ts`: structured JSON logger `log(level, msg, fields)`.
4. `src/shared/http.ts`: helpers for Function URL payload v2 (`APIGatewayProxyEventV2` / `APIGatewayProxyStructuredResultV2`): `json(status, body)`, `readBody(event)` handling `isBase64Encoded`.
5. `src/checkout/index.ts`: handler returns `{ ok: true }` for POST (Stripe comes in wave 2), 405 otherwise. Reads `STRIPE_SECRET_PARAM` env var name only (don't call SSM yet, just leave a TODO wired through `getSecret`).
6. Build script: esbuild each handler → `dist/checkout/index.js` (`--bundle --platform=node --target=node22 --format=esm`, output `.mjs` or set package type so Lambda loads ESM correctly — be explicit and explain). Keep the build structure ready for `dist/stripe-webhook/`.
7. Vitest: handler returns 405 on GET, 200 `{ok:true}` on POST.

## Tasks — `infra/`
1. Hand-write a Pulumi TS project (equivalent to `pulumi new aws-typescript`): `Pulumi.yaml` (name `monkey-academy`, runtime nodejs), `Pulumi.dev.yaml` with `aws:region: eu-north-1` only, `package.json` (`@pulumi/pulumi`, `@pulumi/aws`), `tsconfig.json`, `index.ts`.
2. Resources in `index.ts` (use a small reusable function `createLambda(name, opts)` so webhook can reuse it in wave 2):
   - `aws.iam.Role` + `AWSLambdaBasicExecutionRole` attachment
   - `aws.cloudwatch.LogGroup` `/aws/lambda/<fnName>`, `retentionInDays: 7` (set explicit function `name` so the log group name is known; Lambda `dependsOn` the log group)
   - `aws.ssm.Parameter` `SecureString` from `config.requireSecret('stripeSecretKey')`
   - inline IAM policy: `ssm:GetParameter` on that parameter ARN only (+ note on `kms:Decrypt` if using a CMK; default `aws/ssm` key should not need it)
   - `aws.lambda.Function` runtime `nodejs22.x`, `code: new pulumi.asset.FileArchive('../functions/dist/checkout')`, env `STRIPE_SECRET_PARAM` = parameter **name**, `reservedConcurrentExecutions` configurable (default 5)
   - `aws.lambda.FunctionUrl` `authorizationType: 'NONE'`, CORS `allowOrigins` from config `allowedOrigins` (default `['http://localhost:5173']`), methods POST, headers content-type
   - `export const checkoutUrl`
3. `infra/README.md`: exact commands for the user (`pulumi login`, `pulumi stack init dev`, `pulumi config set --secret stripeSecretKey sk_test_...`, `cd ../functions && npm run build`, `pulumi preview`, `pulumi up`, `curl`, `aws logs tail`).

## Done when
- `functions`: `npm run build`, `npx tsc --noEmit`, `npx vitest run` pass; `dist/checkout/index.*` exists.
- `infra`: `npm install`, `npx tsc --noEmit` pass.

## Report back
Files, commands + output, ESM/CJS decision and why, anything you'd flag for review (IAM scope, reserved concurrency limits on a new account, etc.).
