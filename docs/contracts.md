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

Event: `checkout.session.completed`. Jira issue: project `MONK`, issuetype `Task`, summary `New subscriber: <monkey>, goals: <goals>`, labels `['stripe-<event.id>']` (+ `demo` in prod).
