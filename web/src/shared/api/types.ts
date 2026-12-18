// Mirrors docs/contracts.md verbatim — keep in sync with cms/ and functions/.

export type QuizOption = { label: string; value: string; emoji?: string | null };

export type QuestionStep = {
  type: 'question';
  documentId: string;
  slug: string;              // stable answer key, /^[a-z][a-zA-Z0-9]{0,31}$/ — never derive keys from `order`
  title: string;             // may contain {name} → the monkey's name (fallback "your monkey")
  order: number;
  kind: 'single' | 'multi' | 'text';
  options: QuizOption[];     // empty for kind 'text'
  placeholder: string | null; // kind 'text' only
};

export type InfoStep = {
  type: 'info';              // no answer, not counted in the progress bar
  documentId: string;
  order: number;
  title: string;
  statValue: string;
  statLabel: string;
  body: string;
  baselineLabel: string;
  withPlanLabel: string;
  footnote: string;
  visual: 'moodChart' | 'pictogram';
  pictogramFilled: number | null;  // 0–10, pictogram only
};

export type EmailStep = {
  type: 'email';
  order: number;
  title: string;
  subtitle: string;
  placeholder: string;
  marketingConsentLabel: string;
  privacyNote: string;
};

export type Step = QuestionStep | InfoStep | EmailStep;

export type Plan = {
  documentId: string;
  name: string;
  priceLabel: string;        // e.g. "$9.99"
  period: 'month' | 'quarter' | 'year';   // quarter = 3 months
  priceAmount: number;       // minor units (cents)
  currency: string;          // ISO 4217, lower case
  stripePriceId: string;     // must start with "price_"
  highlighted: boolean;
  features: string[];        // stored as JSON in Strapi
};

export type OnboardingCopy = {
  quizTitle: string;
  loadingTitle: string;      // "Building a plan for your monkey…"
  paywallTitle: string;
  paywallSubtitle: string;
  ctaLabel: string;
  successTitle: string;
  successText: string;
  successAppCtaLabel: string;
  demoEndTitle: string;
  demoEndText: string;
  giftTitle: string;
  giftSubtitle: string;
  giftTapLabel: string;
  giftResultTitle: string;   // contains {percent}
  giftResultText: string;
  giftCtaLabel: string;
};

export type OnboardingResponse = {
  steps: Step[];             // sorted by order asc, published only
  plans: Plan[];
  copy: OnboardingCopy;
};

export type CheckoutRequest = {
  priceId: string;                       // must be in allow-list
  answers: Record<string, string[]>;     // key = question slug → selected values
  email: string;                         // required, ≤ 254 chars
  funnelUserId: string;                  // UUID, persisted in the browser
  marketingConsent: boolean;
  giftTier?: 10 | 15 | 20;               // server maps it to a coupon via an allow-list
};

export type CheckoutResponse = { url: string };

export type CheckoutErrorResponse = { error: 'invalid_request' | 'invalid_price' | 'internal' };
