import * as aws from '@pulumi/aws';
import * as pulumi from '@pulumi/pulumi';
import { createGithubCiRole } from './github-oidc';
import { createLambda } from './lambda';
import { secureParameter } from './secrets';

const config = new pulumi.Config();
const stack = pulumi.getStack();
const prefix = `monkey-academy-${stack}`;

// CORS origins for the browser-facing checkout endpoint. Add the prod domain later:
//   pulumi config set --path 'allowedOrigins[1]' https://example.com
const allowedOrigins = config.getObject<string[]>('allowedOrigins') ?? ['http://localhost:5173'];

// Optional cap on concurrent executions of the public checkout endpoint. Unset (-1) by
// default: new AWS accounts often have an account-wide limit of 10, and Lambda refuses any
// reservation that would leave fewer than 10 unreserved. Opt in on accounts with a higher quota:
//   pulumi config set reservedConcurrency 5
const reservedConcurrency = config.getNumber('reservedConcurrency') ?? -1;

// Stripe Price IDs the checkout Lambda accepts (anything else → 400 invalid_price).
//   pulumi config set --path 'allowedPriceIds[0]' price_...
const allowedPriceIds = config.requireObject<string[]>('allowedPriceIds');
if (
  !Array.isArray(allowedPriceIds) ||
  allowedPriceIds.length === 0 ||
  !allowedPriceIds.every((id) => typeof id === 'string' && id.startsWith('price_'))
) {
  throw new Error('config allowedPriceIds must be a non-empty list of "price_..." IDs');
}

// Gift box tier → Stripe coupon id (percent off, duration once). The checkout Lambda maps the
// browser's `giftTier` through this allow-list; a tier that isn't here → 400. Optional: unset
// means every request with a giftTier is rejected (requests without one still work).
//   pulumi config set --path 'giftCoupons.10' monkey-gift-10
//   pulumi config set --path 'giftCoupons.15' monkey-gift-15
//   pulumi config set --path 'giftCoupons.20' monkey-gift-20
const GIFT_TIERS = ['10', '15', '20'];
const giftCoupons = config.getObject<Record<string, string>>('giftCoupons') ?? {};
if (
  typeof giftCoupons !== 'object' ||
  giftCoupons === null ||
  Array.isArray(giftCoupons) ||
  !Object.entries(giftCoupons).every(
    ([tier, coupon]) =>
      GIFT_TIERS.includes(tier) &&
      typeof coupon === 'string' &&
      // Non-empty, and nothing that would break the "tier:id,tier:id" env format.
      /^[^\s,:]+$/.test(coupon),
  )
) {
  throw new Error('config giftCoupons must map tiers "10"/"15"/"20" to non-empty coupon IDs');
}
// Env format parsed by functions/src/checkout/request.ts (parseGiftCoupons): "10:id,15:id,20:id".
const giftCouponsEnv = GIFT_TIERS.filter((tier) => tier in giftCoupons)
  .map((tier) => `${tier}:${giftCoupons[tier]}`)
  .join(',');

// Where Stripe Checkout sends the user back (success_url / cancel_url base).
const webUrl = config.get('webUrl') ?? 'http://localhost:5173';

// Jira Cloud site, e.g. https://your-site.atlassian.net. Stored as a Pulumi secret so the site
// name stays out of the public repo (not sensitive at runtime; plain Lambda env var).
const jiraBaseUrl = config.requireSecret('jiraBaseUrl');
const jiraProjectKey = config.get('jiraProjectKey') ?? 'MONK';
// Extra labels for every created issue, comma-separated (e.g. `demo` in prod).
const jiraExtraLabels = config.get('jiraExtraLabels') ?? '';

// --- Secrets (SSM SecureString) -------------------------------------------------------
const stripeSecretKey = secureParameter(
  config,
  'stripeSecretKey',
  'stripe-secret-key',
  'Stripe secret key (test mode)',
);
const stripeWebhookSecret = secureParameter(
  config,
  'stripeWebhookSecret',
  'stripe-webhook-secret',
  'Stripe webhook signing secret (whsec_...) for the stripe-webhook Lambda',
);
const jiraEmail = secureParameter(
  config,
  'jiraEmail',
  'jira-email',
  'Jira account email used for Basic auth by the stripe-webhook Lambda',
);
const jiraApiToken = secureParameter(
  config,
  'jiraApiToken',
  'jira-api-token',
  'Jira API token used for Basic auth by the stripe-webhook Lambda',
);

// --- Idempotency table for stripe-webhook ---------------------------------------------
// One item per Stripe event.id: { eventId, status: processing|done, lockedAt, issueKey, expiresAt }.
// Only the key attribute is declared (DynamoDB is schemaless otherwise). Items expire via TTL
// 30 days after the claim (Stripe stops retrying after 3 days). No PITR: the data is a
// short-lived dedupe cache, and the Jira label search rebuilds the guarantee if it's lost.
const processedEvents = new aws.dynamodb.Table('processed-events', {
  name: `${prefix}-processed-events`,
  billingMode: 'PAY_PER_REQUEST',
  hashKey: 'eventId',
  attributes: [{ name: 'eventId', type: 'S' }],
  ttl: { attributeName: 'expiresAt', enabled: true },
  pointInTimeRecovery: { enabled: false },
});

// --- checkout Lambda ------------------------------------------------------------------
const checkout = createLambda('checkout', {
  functionName: `${prefix}-checkout`,
  codeDir: '../functions/dist/checkout',
  environment: {
    // Parameter NAME only; the function reads + caches the value at cold start.
    STRIPE_SECRET_PARAM: stripeSecretKey.name,
    ALLOWED_PRICE_IDS: allowedPriceIds.join(','),
    WEB_URL: webUrl,
    // Same list as the CORS config: an allow-listed Origin is used as the success/cancel base.
    ALLOWED_ORIGINS: allowedOrigins.join(','),
    // Gift tier → coupon allow-list; omitted when giftCoupons isn't configured.
    ...(giftCouponsEnv ? { GIFT_COUPONS: giftCouponsEnv } : {}),
  },
  ssmParameters: [stripeSecretKey],
  // Must exceed the Stripe client budget (2 × 5s + backoff, functions/src/checkout/stripe-client.ts).
  timeout: 15,
  reservedConcurrentExecutions: reservedConcurrency,
  functionUrl: {
    cors: {
      allowOrigins: allowedOrigins,
      allowMethods: ['POST'],
      allowHeaders: ['content-type'],
      maxAge: 3600,
    },
  },
});

// --- stripe-webhook Lambda ------------------------------------------------------------
// Server-to-server (Stripe → Lambda): public Function URL, no CORS. Authenticity comes
// from the Stripe signature check inside the handler, not from the URL.
const stripeWebhook = createLambda('stripe-webhook', {
  functionName: `${prefix}-stripe-webhook`,
  codeDir: '../functions/dist/stripe-webhook',
  environment: {
    // No Stripe secret key: signature verification needs only the signing secret.
    STRIPE_WEBHOOK_SECRET_PARAM: stripeWebhookSecret.name,
    JIRA_EMAIL_PARAM: jiraEmail.name,
    JIRA_TOKEN_PARAM: jiraApiToken.name,
    JIRA_BASE_URL: jiraBaseUrl,
    JIRA_PROJECT_KEY: jiraProjectKey,
    PROCESSED_EVENTS_TABLE: processedEvents.name,
    // Omitted when empty (the handler treats a missing var as "no extra labels").
    ...(jiraExtraLabels ? { JIRA_EXTRA_LABELS: jiraExtraLabels } : {}),
  },
  ssmParameters: [stripeWebhookSecret, jiraEmail, jiraApiToken],
  // Item-level access to the idempotency table only (no Scan/Query, no other tables).
  policyStatements: [
    {
      Effect: 'Allow',
      Action: ['dynamodb:PutItem', 'dynamodb:GetItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem'],
      Resource: [processedEvents.arn],
    },
  ],
  // Cold start (3 SSM reads) + DynamoDB claim + Jira search + create (each Jira call capped at
  // 5 s) + DynamoDB complete.
  timeout: 20, // cold start + DynamoDB + 2 Jira calls (5s each) with headroom
  functionUrl: {},
});

export const checkoutUrl = checkout.url!.functionUrl;
export const checkoutFunctionName = checkout.fn.name;
export const checkoutLogGroup = checkout.logGroup.name;

export const stripeWebhookUrl = stripeWebhook.url!.functionUrl;
export const stripeWebhookFunctionName = stripeWebhook.fn.name;
export const stripeWebhookLogGroup = stripeWebhook.logGroup.name;

export const processedEventsTable = processedEvents.name;

// GitHub Actions role for `pulumi preview` via OIDC. Created only when configured with the
// repo's OIDC `sub` claim prefix (immutable subjects include owner/repo IDs):
//   pulumi config set githubOidcSubPrefix "$(gh api repos/<owner>/<repo>/actions/oidc/customization/sub -q .sub_claim_prefix)"
const githubOidcSubPrefix = config.get('githubOidcSubPrefix');
export const ciRoleArn = githubOidcSubPrefix
  ? createGithubCiRole(prefix, githubOidcSubPrefix, [processedEvents.arn]).arn
  : undefined;
