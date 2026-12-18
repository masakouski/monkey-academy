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
  visual: 'moodChart' | 'pictogram';
  pictogramFilled: number | null; // 0–10, pictogram only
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
  period: 'month' | 'quarter' | 'year';
  priceAmount: number; // minor units
  currency: string; // ISO 4217, lower case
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
  successAppCtaLabel: string;
  demoEndTitle: string;
  demoEndText: string;
  giftTitle: string;
  giftSubtitle: string;
  giftTapLabel: string;
  giftResultTitle: string;
  giftResultText: string;
  giftCtaLabel: string;
};

type OnboardingResponse = {
  steps: Step[]; // sorted by order asc, published only
  plans: Plan[]; // sorted by billing length: month, quarter, year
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
  visual: i.visual === 'pictogram' ? 'pictogram' : 'moodChart',
  pictogramFilled: i.visual === 'pictogram' && typeof i.pictogramFilled === 'number' ? i.pictogramFilled : null,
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
  priceAmount: p.priceAmount,
  currency: p.currency,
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
  successAppCtaLabel: c.successAppCtaLabel ?? '',
  demoEndTitle: c.demoEndTitle ?? '',
  demoEndText: c.demoEndText ?? '',
  giftTitle: c.giftTitle ?? '',
  giftSubtitle: c.giftSubtitle ?? '',
  giftTapLabel: c.giftTapLabel ?? '',
  giftResultTitle: c.giftResultTitle ?? '',
  giftResultText: c.giftResultText ?? '',
  giftCtaLabel: c.giftCtaLabel ?? '',
});

/** Billing length rank: the enum is sorted explicitly, never by its string value. */
const PERIOD_RANK: Record<Plan['period'], number> = { month: 1, quarter: 3, year: 12 };

const byBillingLength = (a: Plan, b: Plan) =>
  (PERIOD_RANK[a.period] ?? Number.MAX_SAFE_INTEGER) - (PERIOD_RANK[b.period] ?? Number.MAX_SAFE_INTEGER) ||
  a.priceAmount - b.priceAmount;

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
        strapi.documents('api::plan.plan').findMany({ status: 'published' }),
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
        plans: plans.map(toPlan).sort(byBillingLength),
        copy: toCopy(copy),
      };

      ctx.body = body;
    },
  }) satisfies Core.Controller;
