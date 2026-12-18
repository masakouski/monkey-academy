import type { Core } from '@strapi/strapi';

/**
 * Original seed content for Monkey Academy (nothing copied from Woofz).
 * Step order, slugs and option values follow docs/contracts.md ("Seed step order and slugs").
 * Orders use gaps of 10 so an editor can insert a step (e.g. 25) without renumbering.
 * Titles may contain the {name} token, replaced in the web app by the monkey's name.
 */
type SeedQuestion = {
  slug: string;
  order: number;
  title: string;
  kind: 'single' | 'multi' | 'text';
  placeholder?: string;
  options: { label: string; value: string; emoji: string }[];
};

export const QUESTIONS: SeedQuestion[] = [
  {
    slug: 'species',
    order: 10,
    title: 'Who is your monkey?',
    kind: 'single',
    options: [
      { label: 'Capuchin, the tiny genius', value: 'capuchin', emoji: '🐒' },
      { label: 'Marmoset, pocket-sized chaos', value: 'marmoset', emoji: '🐵' },
      { label: 'Chimpanzee, the big boss', value: 'chimpanzee', emoji: '🦍' },
    ],
  },
  {
    slug: 'sex',
    order: 20,
    title: 'Is your monkey a boy or a girl?',
    kind: 'single',
    options: [
      { label: 'Boy', value: 'male', emoji: '👦' },
      { label: 'Girl', value: 'female', emoji: '👧' },
    ],
  },
  {
    slug: 'name',
    order: 30,
    title: "What's your monkey's name?",
    kind: 'text',
    placeholder: 'e.g. Banana',
    options: [],
  },
  {
    slug: 'age',
    order: 40,
    title: 'How old is {name}?',
    kind: 'single',
    options: [
      { label: 'Baby (under 1 year)', value: 'baby', emoji: '🍼' },
      { label: 'Youngster (1–3 years)', value: 'youngster', emoji: '🛹' },
      { label: 'Adult (4–10 years)', value: 'adult', emoji: '💼' },
      { label: 'Wise elder (10+ years)', value: 'elder', emoji: '🧓' },
    ],
  },
  {
    slug: 'temperament',
    order: 50,
    title: 'How would you describe {name}?',
    kind: 'single',
    options: [
      { label: 'Calm and cuddly', value: 'calm', emoji: '😌' },
      { label: 'Playful bundle of energy', value: 'playful', emoji: '🤸' },
      { label: 'Stubborn little boss', value: 'stubborn', emoji: '😤' },
      { label: 'Shy and careful', value: 'shy', emoji: '🙈' },
    ],
  },
  {
    slug: 'problems',
    order: 60,
    title: 'What drives you bananas about {name}?',
    kind: 'multi',
    options: [
      { label: 'Steals my phone', value: 'phone-theft', emoji: '📱' },
      { label: 'Throws food at guests', value: 'food-throwing', emoji: '🍌' },
      { label: 'Swings on the curtains', value: 'curtain-swinging', emoji: '🪟' },
      { label: 'Screams at 5 a.m.', value: 'early-screaming', emoji: '⏰' },
      { label: 'Opens the fridge', value: 'fridge-raids', emoji: '🧊' },
    ],
  },
  {
    slug: 'goals',
    order: 70,
    title: 'What should {name} learn?',
    kind: 'multi',
    options: [
      { label: 'Use the potty', value: 'potty', emoji: '🚽' },
      { label: 'High-five on command', value: 'high-five', emoji: '✋' },
      { label: 'Tidy up toys', value: 'tidy-up', emoji: '🧸' },
      { label: 'Stay calm with guests', value: 'calm-guests', emoji: '🧘' },
      { label: 'Fetch the TV remote', value: 'fetch-remote', emoji: '📺' },
    ],
  },
  {
    slug: 'dailyTime',
    order: 80,
    title: 'How much time can you train each day?',
    kind: 'single',
    options: [
      { label: '5 minutes', value: '5', emoji: '⏱️' },
      { label: '10 minutes', value: '10', emoji: '🕙' },
      { label: '15 minutes', value: '15', emoji: '🕒' },
      { label: '20 minutes or more', value: '20plus', emoji: '🏆' },
    ],
  },
];

/** Info screens share the order space with questions; `visual` picks what the web app draws. */
export const EMPATHY_SCREEN = {
  order: 62,
  title: "You're not alone",
  statValue: '7 in 10',
  statLabel: 'monkey owners deal with the same chaos',
  body: "Mischief is how clever monkeys test their world. It's a phase, not a verdict, and it responds to training.",
  baselineLabel: '',
  withPlanLabel: '',
  footnote: 'Illustrative data. Monkey Academy is a demo app.',
  visual: 'pictogram' as const,
  pictogramFilled: 7,
};

export const MOOD_CHART_SCREEN = {
  order: 75,
  title: 'Monkeys on a plan are happier',
  statValue: '+15%',
  statLabel: 'happier after 8 weeks of daily lessons',
  body: 'A few minutes of practice every day turns chaos into routine. Monkeys love knowing what comes next, and their mood climbs week after week.',
  baselineLabel: 'Without a plan',
  withPlanLabel: 'With Monkey Academy',
  footnote: 'Illustrative data. Monkey Academy is a demo app.',
  visual: 'moodChart' as const,
  pictogramFilled: null,
};

export const INFO_SCREENS = [EMPATHY_SCREEN, MOOD_CHART_SCREEN];

/** Email step fields, stored on the onboarding-copy single type (one email step per funnel). */
export const EMAIL_COPY = {
  emailStepOrder: 90,
  emailTitle: "Where should we send {name}'s plan?",
  emailSubtitle: "We'll save your plan to this email so you can open it in the app later.",
  emailPlaceholder: 'you@example.com',
  emailMarketingConsentLabel: 'Send me training tips and offers (optional)',
  emailPrivacyNote: 'We never share your email. You can unsubscribe at any time.',
};

/** The 3-month plan; also created by upgrade-v3 (with the real price ID from env) on an existing DB. */
export const QUARTER_PLAN = {
  name: 'Quarterly Coconut',
  priceLabel: '$24.99',
  period: 'quarter' as const,
  priceAmount: 2499,
  currency: 'usd',
  stripePriceId: 'price_REPLACE_QUARTER',
  highlighted: true,
  features: ['Everything in Monthly', 'Weekly progress report', 'Save 17% vs monthly'],
};

const PLANS = [
  {
    name: 'Monthly Banana',
    priceLabel: '$9.99',
    period: 'month' as const,
    priceAmount: 999,
    currency: 'usd',
    stripePriceId: 'price_REPLACE_MONTH',
    highlighted: false,
    features: ['Personal training plan', '5-minute daily lessons', 'Progress tracker'],
  },
  QUARTER_PLAN,
  {
    name: 'Yearly Jungle',
    priceLabel: '$59.99',
    period: 'year' as const,
    priceAmount: 5999,
    currency: 'usd',
    stripePriceId: 'price_REPLACE_YEAR',
    highlighted: false,
    features: [
      'Everything in Quarterly',
      'Weekly live Q&A with trainers',
      'Bonus trick library',
      'Save 50% vs monthly',
    ],
  },
];

/** Gift box (/gift), "Download the app" on /success and the demo-end page (/app). Filled by upgrade-v3 when empty. */
export const GIFT_AND_DEMO_COPY = {
  successAppCtaLabel: 'Download the app',
  demoEndTitle: 'Thanks for trying the demo!',
  demoEndText:
    'Monkey Academy is a demo of a possible onboarding funnel, not a real app.\nIn a real product, you would now install the app, sign in with the same email using a one-time code, and find your paid plan and quiz answers already there.',
  giftTitle: 'A little gift before your plan',
  giftSubtitle: 'Monkeys love surprises. So do we.',
  giftTapLabel: 'Tap to open',
  giftResultTitle: 'You unlocked {percent} off your first payment',
  giftResultText: 'Your discount is saved and applied on the next screen.',
  giftCtaLabel: 'Claim my discount',
};

const COPY = {
  ...EMAIL_COPY,
  ...GIFT_AND_DEMO_COPY,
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
 * so restarts never duplicate data. An existing DB is brought up to date by upgrade-v2.ts / upgrade-v3.ts instead.
 */
export const seed = async (strapi: Core.Strapi) => {
  if (process.env.SEED !== 'true') return;

  const questions = strapi.documents('api::question.question');
  const infoScreens = strapi.documents('api::info-screen.info-screen');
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
  for (const i of INFO_SCREENS) {
    await infoScreens.create({ data: i, status: 'published' });
  }
  for (const p of PLANS) {
    await plans.create({ data: p, status: 'published' });
  }
  await copy.create({ data: COPY, status: 'published' });

  strapi.log.info(
    `[seed] created and published ${QUESTIONS.length} questions, ${INFO_SCREENS.length} info screen(s), ${PLANS.length} plans and onboarding copy`,
  );
};
