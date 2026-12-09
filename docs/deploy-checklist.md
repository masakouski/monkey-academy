# Wave 3 — Deploy checklist (done by hand)

These steps touch real accounts, so you run them yourself. Claude reviews the output. Paste the output of each **✔ check** into the chat.

> **Never paste secret values into the chat.** Run `pulumi config set --secret <key>` with no value and paste the secret at its prompt.
> Commands below have no inline `#` comments: zsh doesn't treat `#` as a comment by default and would pass it on as arguments.

## 1. CLIs (macOS)
```sh
brew install pulumi/tap/pulumi stripe/stripe-cli/stripe gh
pulumi version && stripe version && gh --version
```

## 2. AWS access to the work account `ma` (region eu-north-1)
`aws login` uses the same identity as the console, with no long-lived keys. Fallback: IAM user + MFA + access key, then `aws configure --profile monkey` (region eu-north-1).
```sh
aws login --profile monkey
aws sts get-caller-identity --profile monkey
aws lambda get-account-settings --profile monkey --region eu-north-1 --query 'AccountLimit.ConcurrentExecutions'
```
✔ check: `Account` is the `ma` account ID (see spec Step 0). The concurrency limit decides `reservedConcurrency`: at 10 (new accounts) leave it off, because AWS keeps 10 unreserved.

## 3. Stripe (Test mode)
1. Dashboard → Product catalog → **Monkey Academy Pro** with two recurring prices: monthly $9.99 and yearly $59.99. Copy both `price_...` IDs.
2. Developers → API keys → copy the **secret test key** `sk_test_...`.
3. `stripe login`

## 4. Jira
- Create a **personal** API token at id.atlassian.com → Security → API tokens (starts with `ATATT`). An organization API key from admin.atlassian.com (comes with an Org ID) is for the Admin API and won't work.
- Check that project `MONK` has the **Task** issue type and that **Labels** is on its create screen.

## 5. Pulumi: first deploy
Run from `infra/`. Each `--secret` line without a value prompts for it.
```sh
npm ci && pulumi login && pulumi stack init dev
export AWS_PROFILE=monkey
pulumi config set aws:region eu-north-1
pulumi config set --path 'allowedPriceIds[0]' price_MONTHLY
pulumi config set --path 'allowedPriceIds[1]' price_YEARLY
pulumi config set --secret jiraBaseUrl https://SITE.atlassian.net
pulumi config set --secret stripeSecretKey
pulumi config set --secret jiraEmail
pulumi config set --secret jiraApiToken
pulumi config set --secret stripeWebhookSecret whsec_placeholder
cd ../functions && npm ci && npm run build && cd ../infra
pulumi preview
pulumi up
pulumi stack output
```
✔ check: paste the `pulumi preview` summary, then `checkoutUrl` and `stripeWebhookUrl` from `pulumi stack output`. `whsec_placeholder` is a dummy: the real signing secret only exists once the webhook URL exists (step 6).

## 6. Register the Stripe webhook
Stripe CLI (logged in with `stripe login`). The signing secret goes straight into Pulumi and is never printed:
```sh
stripe webhook_endpoints create -d url="$(pulumi stack output stripeWebhookUrl)" -d "enabled_events[]=checkout.session.completed" | jq -r .secret | pulumi config set --secret stripeWebhookSecret
pulumi config get stripeWebhookSecret | cut -c1-6
pulumi up
```
✔ check: the second command prints `whsec_`; `pulumi up` updates only the `stripe-webhook-secret` SSM parameter.

Dashboard alternative (Test mode): Developers → Webhooks → Add endpoint → URL = `stripeWebhookUrl`, event `checkout.session.completed` → Reveal signing secret → `pulumi config set --secret stripeWebhookSecret` → `pulumi up`. Use one way only: each endpoint has its own secret.

## 7. Smoke tests
```sh
curl -s -X POST "$(pulumi stack output checkoutUrl)" -H 'content-type: application/json' -d '{}'
#   ✔ 400 invalid_request
curl -s -X POST "$(pulumi stack output stripeWebhookUrl)" -H 'stripe-signature: t=1,v1=bad' -d '{}'
#   ✔ 400
aws logs tail "$(pulumi stack output stripeWebhookLogGroup)" --follow --profile monkey
```

## 8. End to end, locally
- Put the real price IDs into Strapi plans (admin → Plan → `stripePriceId`) and publish.
- `web/.env`: `VITE_CONTENT_SOURCE=cms`, `VITE_CMS_URL=http://localhost:1337`, `VITE_CHECKOUT_URL=<checkoutUrl>`.
- Run `cms` and `web`, complete the quiz, and pay with card 4242 4242 4242 4242.
- ✔ check: you land on `/success`, a new `MONK` issue appears in Jira, and the logs show `jira.created`.
- Idempotency: `stripe events resend <evt_id> --webhook-endpoint <we_id>` → logs show `webhook.duplicate`, no second issue.
