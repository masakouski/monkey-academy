// Mirrors docs/contracts.md verbatim — keep in sync with cms/ and functions/.

export type QuizOption = { label: string; value: string; emoji?: string | null };

export type Question = {
  documentId: string;
  title: string;
  order: number;
  kind: 'single' | 'multi';
  options: QuizOption[];
};

export type Plan = {
  documentId: string;
  name: string;
  priceLabel: string;        // e.g. "$9.99"
  period: 'month' | 'year';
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
};

export type OnboardingResponse = {
  questions: Question[];     // sorted by order asc, published only
  plans: Plan[];
  copy: OnboardingCopy;
};

export type CheckoutRequest = {
  priceId: string;                       // must be in allow-list
  answers: Record<string, string[]>;     // key = question order as string ("1".."4") → selected option values
};

export type CheckoutResponse = { url: string };

export type CheckoutErrorResponse = { error: 'invalid_request' | 'invalid_price' | 'internal' };
