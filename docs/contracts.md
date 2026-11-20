# Contracts

Shared shapes between `cms/`, `web/` and `functions/`. Any change here must be reflected in all three. Field names follow Strapi 5 REST (flat objects, `documentId`, no `data.attributes`).

## `GET {CMS_URL}/api/onboarding` (custom Strapi endpoint)

```ts
type QuizOption = { label: string; value: string; emoji?: string | null };

type Question = {
  documentId: string;
  title: string;
  order: number;
  kind: 'single' | 'multi';
  options: QuizOption[];
};

type Plan = {
  documentId: string;
  name: string;
  priceLabel: string;        // e.g. "$9.99"
  period: 'month' | 'year';
  stripePriceId: string;     // must start with "price_"
  highlighted: boolean;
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
};

type OnboardingResponse = {
  questions: Question[];     // sorted by order asc, published only
  plans: Plan[];
  copy: OnboardingCopy;
};
```

Question order (seed content): 1 species (`single`), 2 age (`single`), 3 problems (`multi`), 4 goals (`multi`).
Option `value`s for species: `capuchin`, `marmoset`, `chimpanzee`.

## `POST {CHECKOUT_URL}` (Lambda `checkout`, Function URL)

Request:
```ts
type CheckoutRequest = {
  priceId: string;                       // must be in allow-list
  answers: Record<string, string[]>;     // key = question order as string ("1".."4") → selected option values
};
```
Response 200: `{ url: string }` (Stripe Checkout URL).
Response 400: `{ error: 'invalid_request' | 'invalid_price' }`. 500: `{ error: 'internal' }`.

Stripe session metadata (strings, ≤500 chars each): `monkey` (species value), `age`, `problems` (comma-joined), `goals` (comma-joined).

## Stripe webhook → Jira

Event: `checkout.session.completed` with `payment_status === 'paid'`. Jira issue: project `MONK`, issuetype `Task`, summary `New subscriber: <monkey>, goals: <goals>`, labels `['stripe-<event.id>']` (+ `demo` in prod).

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
