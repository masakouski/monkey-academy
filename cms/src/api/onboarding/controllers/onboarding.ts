import type { Core } from '@strapi/strapi';

/**
 * Shapes below mirror docs/contracts.md (`OnboardingResponse`).
 * Only contract fields are returned; Strapi internals (id, createdAt, publishedAt, locale, ...) are stripped.
 */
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
  priceLabel: string;
  period: 'month' | 'year';
  stripePriceId: string;
  highlighted: boolean;
  features: string[];
};

type OnboardingCopy = {
  quizTitle: string;
  loadingTitle: string;
  paywallTitle: string;
  paywallSubtitle: string;
  ctaLabel: string;
  successTitle: string;
  successText: string;
};

type OnboardingResponse = {
  questions: Question[];
  plans: Plan[];
  copy: OnboardingCopy;
};

// Loose input type: what the Document Service returns, minus the parts we don't rely on.
type Doc = Record<string, any>;

const toOption = (o: Doc): QuizOption => ({
  label: o.label,
  value: o.value,
  emoji: o.emoji ?? null,
});

const toQuestion = (q: Doc): Question => ({
  documentId: q.documentId,
  title: q.title,
  order: q.order,
  kind: q.kind,
  options: Array.isArray(q.options) ? q.options.map(toOption) : [],
});

const toPlan = (p: Doc): Plan => ({
  documentId: p.documentId,
  name: p.name,
  priceLabel: p.priceLabel,
  period: p.period,
  stripePriceId: p.stripePriceId,
  highlighted: Boolean(p.highlighted),
  features: Array.isArray(p.features) ? p.features.map(String) : [],
});

const toCopy = (c: Doc): OnboardingCopy => ({
  quizTitle: c.quizTitle,
  loadingTitle: c.loadingTitle,
  paywallTitle: c.paywallTitle,
  paywallSubtitle: c.paywallSubtitle,
  ctaLabel: c.ctaLabel,
  successTitle: c.successTitle,
  successText: c.successText,
});

export default ({ strapi }: { strapi: Core.Strapi }) =>
  ({
    async find(ctx) {
      const [questions, plans, copy] = await Promise.all([
        strapi.documents('api::question.question').findMany({
          status: 'published',
          populate: ['options'],
          sort: 'order:asc',
        }),
        strapi.documents('api::plan.plan').findMany({
          status: 'published',
          sort: 'period:asc',
        }),
        strapi.documents('api::onboarding-copy.onboarding-copy').findFirst({
          status: 'published',
        }),
      ]);

      if (!copy) {
        return ctx.notFound('Onboarding copy is not published');
      }

      const body: OnboardingResponse = {
        questions: questions.map(toQuestion),
        plans: plans.map(toPlan),
        copy: toCopy(copy),
      };

      ctx.body = body;
    },
  }) satisfies Core.Controller;
