# Plan W2-C — Webhook hardening: DynamoDB idempotency, least privilege, paid-only

**Context:** review of wave 2 (`docs/ai-log.md` #2B). Read `CLAUDE.md`, `docs/contracts.md`, then `functions/src/stripe-webhook/**`, `functions/src/shared/**`, `infra/**`.
**Scope:** `functions/src/stripe-webhook/**`, new `functions/src/shared/idempotency.ts` (+ test), `functions/package.json` + lockfile (add `@aws-sdk/client-dynamodb`), `infra/**`, and the "Stripe webhook → Jira" section of `docs/contracts.md`. You're the only agent running. No commits, no pulumi, no AWS/Stripe/Jira calls.

## 1. Remove the Stripe secret key from the webhook
- Use the static `Stripe.webhooks.constructEvent` (confirm in installed stripe@23 types). Drop `STRIPE_SECRET_PARAM` from the webhook handler, its tests, its env and its SSM policy in infra. The webhook reads only 3 params: whsec, Jira email and Jira token.

## 2. Paid-only
- For `checkout.session.completed`: if `session.payment_status !== 'paid'`, log `webhook.not_paid` with `eventId` and `paymentStatus`, then return 200 `{ ignored: 'not_paid' }`.

## 3. DynamoDB idempotency (replaces the Jira search as the primary guard)
- Table: partition key `eventId` (S), attributes `status` (`processing` | `done`), `lockedAt` (epoch ms), `issueKey`, and `expiresAt` (epoch seconds, TTL at 30 days).
- `shared/idempotency.ts` with an injectable `DynamoDBClient`:
  - `claim(eventId)`: conditional `PutItem` with `attribute_not_exists(eventId) OR (#s = :processing AND lockedAt < :staleBefore)`, where stale means 5 minutes. Returns `'claimed'`. On `ConditionalCheckFailedException`, it reads the item and returns `'done'` (with `issueKey`) or `'in_progress'`.
  - `complete(eventId, issueKey)`: `UpdateItem` setting `status = done` and `issueKey`.
  - `release(eventId)`: `DeleteItem` conditional on `#s = :processing`.
- Handler flow, after signature, event type and paid checks:
  - `claim` returns `done` → 200 `{ duplicate: true, issueKey }`
  - `claim` returns `in_progress` → 409 (Stripe retries later)
  - `claim` returns `claimed` → keep the Jira label search as a secondary guard. If the search finds an issue, call `complete` and return the duplicate response. Otherwise create the issue, call `complete`, and return 200 `{ issueKey }`.
  - Jira error → `release`, then 500.
  - DynamoDB errors → 500 with log `idempotency.error`.
- Env: `PROCESSED_EVENTS_TABLE`.
- Tests (mock the DynamoDB client with `vi.fn` on `send`; no extra mocking library unless trivial):
  - claim, complete and release logic, including the stale-lock reclaim
  - handler: duplicate-done, in-progress → 409, Jira failure → release called, happy path → complete called, not_paid ignored

## 4. Infra
- `aws.dynamodb.Table` named `monkey-academy-<stack>-processed-events`: `PAY_PER_REQUEST`, hash key `eventId`, TTL on `expiresAt`, point-in-time recovery off. Check field names against the installed @pulumi/aws types.
- Webhook role: an inline policy allowing `dynamodb:PutItem`, `GetItem`, `UpdateItem` and `DeleteItem` on the table ARN only.
- Add a way for `createLambda` to accept extra policy statements if it doesn't have one yet. Keep existing URNs stable.
- Export `processedEventsTable`.
- Update `infra/README.md` and `docs/contracts.md` to cover the idempotency flow and the new resource.
- Re-run the `pulumi.runtime.setMocks` check (script at `/private/tmp/claude-501/-Users-masakouski-stuff-monkey-academy/a9e70d8c-48ba-4152-bc2c-04b8c4531e1c/scratchpad/infra-mock/runner/run.js`; adapt it). Report the resource count and the webhook env/policies.

## Done when
- functions: build, tsc and vitest all pass.
- infra: tsc passes and the mock run succeeds.

## Report back
Files changed, commands run with output, deviations, and doubts.
