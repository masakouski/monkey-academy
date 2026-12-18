import type { Core } from '@strapi/strapi';

/**
 * Shapes below mirror docs/contracts.md (`OnboardingResponse`).
 * Only contract fields are returned; Strapi internals (id, createdAt, publishedAt, locale, ...) are stripped.
 */
type QuizOption = { label: string; value: string; emoji?: string | null };

type QuestionStep = {
  type: 'question';
  documentId: string;
  slug: string;
  title: string;
  order: number;
  kind: 'single' | 'multi' | 'text';
  options: QuizOption[]; // empty for kind 'text'
  placeholder: string | null; // kind 'text' only, else null
};

type InfoStep = {
  type: 'info';
  documentId: string;
  order: number;
  title: string;
  statValue: string;
  statLabel: string;
  body: string;
  baselineLabel: string;
  withPlanLabel: string;
  footnote: string;
};

type EmailStep = {
  type: 'email';
  order: number;
  title: string;
  subtitle: string;
  placeholder: string;
  marketingConsentLabel: string;
  privacyNote: string;
};

type Step = QuestionStep | InfoStep | EmailStep;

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
  steps: Step[]; // sorted by order asc, published only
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

const toQuestionStep = (q: Doc): QuestionStep => {
  const isText = q.kind === 'text';
  return {
    type: 'question',
    documentId: q.documentId,
    slug: q.slug,
    title: q.title,
    order: q.order,
    kind: q.kind,
    options: !isText && Array.isArray(q.options) ? q.options.map(toOption) : [],
    placeholder: isText ? (q.placeholder ?? '') : null,
  };
};

const toInfoStep = (i: Doc): InfoStep => ({
  type: 'info',
  documentId: i.documentId,
  order: i.order,
  title: i.title,
  statValue: i.statValue ?? '',
  statLabel: i.statLabel ?? '',
  body: i.body ?? '',
  baselineLabel: i.baselineLabel ?? '',
  withPlanLabel: i.withPlanLabel ?? '',
  footnote: i.footnote ?? '',
});

/** The email step lives on the copy single type; it is omitted only when emailStepOrder is empty. */
const toEmailStep = (c: Doc): EmailStep | null =>
  c.emailStepOrder == null
    ? null
    : {
        type: 'email',
        order: c.emailStepOrder,
        title: c.emailTitle ?? '',
        subtitle: c.emailSubtitle ?? '',
        placeholder: c.emailPlaceholder ?? '',
        marketingConsentLabel: c.emailMarketingConsentLabel ?? '',
        privacyNote: c.emailPrivacyNote ?? '',
      };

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
      const [questions, infoScreens, plans, copy] = await Promise.all([
        strapi.documents('api::question.question').findMany({
          status: 'published',
          populate: ['options'],
          sort: 'order:asc',
        }),
        strapi.documents('api::info-screen.info-screen').findMany({
          status: 'published',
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

      const emailStep = toEmailStep(copy);
      const steps: Step[] = [
        ...questions.map(toQuestionStep),
        ...infoScreens.map(toInfoStep),
        ...(emailStep ? [emailStep] : []),
      ].sort((a, b) => a.order - b.order); // stable: equal orders keep question → info → email

      const body: OnboardingResponse = {
        steps,
        plans: plans.map(toPlan),
        copy: toCopy(copy),
      };

      ctx.body = body;
    },
  }) satisfies Core.Controller;
