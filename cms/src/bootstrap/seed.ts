import type { Core } from '@strapi/strapi';

/**
 * Original seed content for Monkey Academy (nothing copied from Woofz).
 * Question order and species values follow docs/contracts.md.
 */
const QUESTIONS = [
  {
    order: 1,
    title: 'Who is your monkey?',
    kind: 'single' as const,
    options: [
      { label: 'Capuchin, the tiny genius', value: 'capuchin', emoji: '🐒' },
      { label: 'Marmoset, pocket-sized chaos', value: 'marmoset', emoji: '🐵' },
      { label: 'Chimpanzee, the big boss', value: 'chimpanzee', emoji: '🦍' },
    ],
  },
  {
    order: 2,
    title: 'How old is your monkey?',
    kind: 'single' as const,
    options: [
      { label: 'Baby (under 1 year)', value: 'baby', emoji: '🍼' },
      { label: 'Youngster (1–3 years)', value: 'youngster', emoji: '🛹' },
      { label: 'Adult (4–10 years)', value: 'adult', emoji: '💼' },
      { label: 'Wise elder (10+ years)', value: 'elder', emoji: '🧓' },
    ],
  },
  {
    order: 3,
    title: 'What drives you bananas?',
    kind: 'multi' as const,
    options: [
      { label: 'Steals my phone', value: 'phone-theft', emoji: '📱' },
      { label: 'Throws food at guests', value: 'food-throwing', emoji: '🍌' },
      { label: 'Swings on the curtains', value: 'curtain-swinging', emoji: '🪟' },
      { label: 'Screams at 5 a.m.', value: 'early-screaming', emoji: '⏰' },
      { label: 'Opens the fridge', value: 'fridge-raids', emoji: '🧊' },
    ],
  },
  {
    order: 4,
    title: 'What should your monkey learn?',
    kind: 'multi' as const,
    options: [
      { label: 'Use the potty', value: 'potty', emoji: '🚽' },
      { label: 'High-five on command', value: 'high-five', emoji: '✋' },
      { label: 'Tidy up toys', value: 'tidy-up', emoji: '🧸' },
      { label: 'Stay calm with guests', value: 'calm-guests', emoji: '🧘' },
      { label: 'Fetch the TV remote', value: 'fetch-remote', emoji: '📺' },
    ],
  },
];

const PLANS = [
  {
    name: 'Monthly Banana',
    priceLabel: '$9.99',
    period: 'month' as const,
    stripePriceId: 'price_REPLACE_MONTH',
    highlighted: false,
    features: ['Personal training plan', '5-minute daily lessons', 'Progress tracker'],
  },
  {
    name: 'Yearly Jungle',
    priceLabel: '$59.99',
    period: 'year' as const,
    stripePriceId: 'price_REPLACE_YEAR',
    highlighted: true,
    features: [
      'Everything in Monthly',
      'Save 50% vs monthly',
      'Bonus trick library',
      'Chat with a primate coach',
    ],
  },
];

const COPY = {
  quizTitle: "Let's get to know your monkey",
  loadingTitle: 'Building a plan for your monkey…',
  paywallTitle: 'Your monkey training plan is ready',
  paywallSubtitle:
    'Short daily lessons tailored to your monkey’s age, habits and goals. Cancel anytime.',
  ctaLabel: 'Start training',
  successTitle: 'Welcome to Monkey Academy!',
  successText:
    'Your subscription is active. Check your inbox for the first lesson — and hide the bananas.',
};

/**
 * Seeds and publishes onboarding content. Runs only when SEED=true and the content tables are empty,
 * so restarts never duplicate data.
 */
export const seed = async (strapi: Core.Strapi) => {
  if (process.env.SEED !== 'true') return;

  const questions = strapi.documents('api::question.question');
  const plans = strapi.documents('api::plan.plan');
  const copy = strapi.documents('api::onboarding-copy.onboarding-copy');

  const [questionCount, planCount, existingCopy] = await Promise.all([
    questions.count({}),
    plans.count({}),
    copy.findFirst({}),
  ]);

  if (questionCount > 0 || planCount > 0 || existingCopy) {
    strapi.log.info('[seed] content already present, skipping');
    return;
  }

  for (const q of QUESTIONS) {
    await questions.create({ data: q, status: 'published' });
  }
  for (const p of PLANS) {
    await plans.create({ data: p, status: 'published' });
  }
  await copy.create({ data: COPY, status: 'published' });

  strapi.log.info(
    `[seed] created and published ${QUESTIONS.length} questions, ${PLANS.length} plans and onboarding copy`,
  );
};
