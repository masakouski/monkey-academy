# Contracts

Shared shapes between `cms/`, `web/` and `functions/`. Any change here must be reflected in all three. Field names follow Strapi 5 REST (flat objects, `documentId`, no `data.attributes`).

## `GET {CMS_URL}/api/onboarding` (custom Strapi endpoint)

The funnel is one ordered list of steps of three types. `order` is one shared number space across all types (seed uses gaps: 10, 20, 30…, so an editor can insert 25 without renumbering).

```ts
type QuizOption = { label: string; value: string; emoji?: string | null };

type QuestionStep = {
  type: 'question';
  documentId: string;
  slug: string;              // stable answer key, /^[a-z][a-zA-Z0-9]{0,31}$/ — never derive keys from `order`
  title: string;             // may contain the token {name} → replaced by the monkey's name (fallback "your monkey")
  order: number;
  kind: 'single' | 'multi' | 'text';
  options: QuizOption[];     // empty for kind 'text'
  placeholder: string | null; // kind 'text' only, else null
};

type InfoStep = {
  type: 'info';              // no answer, not counted in the progress bar
  documentId: string;
  order: number;
  title: string;
  statValue: string;         // "+15%"
  statLabel: string;         // "happier after 8 weeks"
  body: string;
  baselineLabel: string;     // chart series: "Without a plan" (may be "" when visual is pictogram)
  withPlanLabel: string;     // chart series: "With Monkey Academy" (may be "" when visual is pictogram)
  footnote: string;          // "Illustrative data…" — the app is fictional, the number must say so
  visual: 'moodChart' | 'pictogram';
  pictogramFilled: number | null;  // 0–10, pictogram only: how many of 10 monkey heads are filled
};

type EmailStep = {
  type: 'email';             // exactly one per funnel; stored on the onboarding-copy single type
  order: number;
  title: string;
  subtitle: string;
  placeholder: string;
  marketingConsentLabel: string;  // optional checkbox, unchecked by default
  privacyNote: string;
};

type Step = QuestionStep | InfoStep | EmailStep;

type Plan = {
  documentId: string;
  name: string;
  priceLabel: string;        // e.g. "$9.99"
  period: 'month' | 'quarter' | 'year';   // quarter = 3 months
  priceAmount: number;       // minor units (cents), e.g. 2499
  currency: string;          // ISO 4217, lower case, e.g. "usd"
  stripePriceId: string;     // must start with "price_"
  highlighted: boolean;      // exactly one: the "Most popular" plan (seed: quarter)
  features: string[];        // stored as JSON in Strapi
};

type OnboardingCopy = {
  quizTitle: string;
  loadingTitle: string;      // "Building a plan for your monkey…"
  paywallTitle: string;
  paywallSubtitle: string;
  ctaLabel: string;
  successTitle: string;
  successText: string;
  successAppCtaLabel: string;   // "Download the app" → /app
  demoEndTitle: string;         // /app page
  demoEndText: string;          // /app page, may contain line breaks
  giftTitle: string;            // /gift page, before the paywall
  giftSubtitle: string;
  giftTapLabel: string;         // "Pick a box" (label under the three boxes)
  giftResultTitle: string;      // contains {percent}, e.g. "You unlocked {percent} off your first payment"
  giftResultText: string;
  giftCtaLabel: string;         // "Claim my discount"
};

type OnboardingResponse = {
  steps: Step[];             // sorted by order asc, published only
  plans: Plan[];             // sorted by billing length: month, quarter, year
  copy: OnboardingCopy;
};
```

Seed step order and slugs:

| order | type | slug | kind | values |
|---|---|---|---|---|
| 10 | question | `species` | single | `capuchin`, `marmoset`, `chimpanzee` |
| 20 | question | `sex` | single | `male`, `female` |
| 30 | question | `name` | text | free text, trimmed, 1–20 chars, first letter upper-cased (web while typing, checkout again) |
| 40 | question | `age` | single | `baby`, `youngster`, `adult`, `elder` |
| 50 | question | `temperament` | single | `calm`, `playful`, `stubborn`, `shy` |
| 60 | question | `problems` | multi | (seed values) |
| 62 | info | — | — | empathy: "7 in 10", visual `pictogram`, 7 filled |
| 70 | question | `goals` | multi | (seed values) |
| 80 | question | `dailyTime` | single | `5`, `10`, `15`, `20plus` |
| 85 | info | — | — | "+15% happier", visual `moodChart` |
| 90 | email | — | — | — |

Progress bar counts question and email steps (9 in the seed); info steps are not counted.

Routes after the steps: `/loading` → `/gift` → `/paywall` → Stripe → `/success` → `/app` (demo end).

## `POST {CHECKOUT_URL}` (Lambda `checkout`, Function URL)

Request:
```ts
type CheckoutRequest = {
  priceId: string;                       // must be in allow-list
  answers: Record<string, string[]>;     // key = question slug → selected values (kind 'text': one trimmed string)
  email: string;                         // required, trimmed, ≤ 254 chars, x@y.z shape
  funnelUserId: string;                  // UUID, generated in the browser, persisted
  marketingConsent: boolean;
  giftTier?: 10 | 15 | 20;               // won on /gift (the web always sends 15: every box holds 15%); server maps it to a coupon via an allow-list
};
```
Response 200: `{ url: string }` (Stripe Checkout URL).
Response 400: `{ error: 'invalid_request' | 'invalid_price' }`. 500: `{ error: 'internal' }`.

Stripe session: `customer_email = email` (prefilled on Stripe's page), `client_reference_id = funnelUserId`, and with a `giftTier`: `discounts: [{ coupon }]` where the coupon comes from the `GIFT_COUPONS` allow-list (`10:monkey-gift-10,15:monkey-gift-15,20:monkey-gift-20`; percent off, `duration: once`). Any other `giftTier` value → 400 `invalid_request`.

Stripe session metadata (strings, ≤500 chars each, empty values omitted), mapped **by slug**: `monkey` ← `species`, `sex`, `name`, `age`, `temperament`, `problems` (comma-joined), `goals` (comma-joined), `dailyTime`, `consent` (`"true"`/`"false"`), `giftTier` (`"10"`/`"15"`/`"20"`, only when present). Unknown slugs are ignored. **The email never goes into metadata, logs or Jira.**

## Stripe webhook → Jira

Event: `checkout.session.completed` with `payment_status === 'paid'`. Jira issue: project `MONK`, issuetype `Task`, summary `New subscriber: <monkey>, goals: <goals>`, labels `['stripe-<event.id>']` (+ `demo` in prod). Description (ADF) lists the metadata fields present (name, species, sex, age, temperament, problems, goals, daily time, consent, gift discount `<tier>%` when `giftTier` is present) and the Stripe customer ID; no email. A valid `giftTier` that is missing from `GIFT_COUPONS` (env unset or partial) → 400 `invalid_request`, before any Stripe call.

Signature is verified with the webhook signing secret only (static `Stripe.webhooks.constructEvent`); the webhook has no Stripe secret key.

Responses (Stripe retries any non-2xx):

| Status | Body | When |
|---|---|---|
| 200 | `{ issueKey }` | issue created |
| 200 | `{ duplicate: true, issueKey }` | event already processed (DynamoDB `done`, or Jira label search found the issue) |
| 200 | `{ ignored: true }` | other event type |
| 200 | `{ ignored: 'not_paid' }` | `payment_status` is not `paid` |
| 400 | `{ error: 'invalid_signature' }` | bad / missing `stripe-signature` |
| 405 | `{ error: 'method_not_allowed' }` | not POST |
| 409 | `{ error: 'in_progress' }` | another invocation holds the lock for this event |
| 500 | `{ error: 'internal' }` | config, DynamoDB or Jira error |

Idempotency table `monkey-academy-<stack>-processed-events` (env `PROCESSED_EVENTS_TABLE`), one item per event:

```ts
type ProcessedEvent = {
  eventId: string;                    // partition key (S) = Stripe event.id
  status: 'processing' | 'done';
  lockedAt: number;                   // epoch ms of the claim
  issueKey?: string;                  // set when done
  expiresAt: number;                  // epoch seconds, TTL = claim + 30 days
};
```

Flow: claim (conditional PutItem: absent, or `processing` with `lockedAt` older than 5 min) → Jira label search (secondary guard) → create issue → complete (`status = done`, `issueKey`). Jira error → release (DeleteItem if still `processing`) → 500.
