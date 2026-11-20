# Wave 3 — Deploy checklist (done by hand)

These steps touch real accounts, so you run them yourself. Claude reviews the output. Paste the output of each **✔ check** into the chat.

## 1. CLIs (macOS)
```sh
brew install pulumi/tap/pulumi stripe/stripe-cli/stripe gh
pulumi version && stripe version && gh --version
```

## 2. AWS access to the work account `ma` (region eu-north-1)
```sh
aws login --profile monkey          # try first: same identity as the console, no long-lived keys
# fallback: IAM user + MFA + access key → aws configure --profile monkey (region eu-north-1)
aws sts get-caller-identity --profile monkey     # ✔ check: Account = the `ma` account ID (see spec Step 0)
aws lambda get-account-settings --profile monkey --region eu-north-1 \
  --query 'AccountLimit.ConcurrentExecutions'    # ✔ check: decides whether reservedConcurrency can be enabled
```

## 3. Stripe (Test mode)
1. Dashboard → Product catalog → **Monkey Academy Pro** with two recurring prices: monthly $9.99 and yearly $59.99. Copy both `price_...` IDs.
2. Developers → API keys → copy the **secret test key** `sk_test_...`.
3. `stripe login`

## 4. Jira
- Create an API token at id.atlassian.com → Security → API tokens.
- Check that project `MONK` has the **Task** issue type and that **Labels** is on its create screen.

## 5. Pulumi: first deploy
```sh
cd infra && npm ci && pulumi login && pulumi stack init dev
export AWS_PROFILE=monkey
pulumi config set aws:region eu-north-1
pulumi config set --secret stripeSecretKey sk_test_...
pulumi config set --secret stripeWebhookSecret whsec_placeholder   # real value comes in step 6
pulumi config set --secret jiraEmail <your Jira email>
pulumi config set --secret jiraApiToken                            # prompts for the value
pulumi config set --path 'allowedPriceIds[0]' price_...
pulumi config set --path 'allowedPriceIds[1]' price_...
pulumi config set jiraBaseUrl https://<site>.atlassian.net
cd ../functions && npm ci && npm run build && cd ../infra
pulumi preview      # ✔ check: paste the summary (resource count, no errors)
pulumi up
pulumi stack output  # ✔ check: checkoutUrl, stripeWebhookUrl
```

## 6. Register the Stripe webhook
1. Dashboard → Developers → Webhooks → Add endpoint. URL = `stripeWebhookUrl`, event = `checkout.session.completed`.
2. Reveal the signing secret, then run `pulumi config set --secret stripeWebhookSecret whsec_...` and `pulumi up`.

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
