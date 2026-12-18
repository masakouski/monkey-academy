// Validates an /api/onboarding response before it is written as the shipped content snapshot.
// Plain JS (JSDoc) so `node scripts/pull-content.mjs` runs without a build step.

const COPY_KEYS = [
  'quizTitle',
  'loadingTitle',
  'paywallTitle',
  'paywallSubtitle',
  'ctaLabel',
  'successTitle',
  'successText',
  'successAppCtaLabel',
  'demoEndTitle',
  'demoEndText',
  'giftTitle',
  'giftSubtitle',
  'giftTapLabel',
  'giftResultTitle',
  'giftResultText',
  'giftCtaLabel',
];

const INFO_KEYS = ['statValue', 'statLabel', 'body', 'footnote'];
/** Chart legend texts: required for the mood chart only (the pictogram has no legend). */
const CHART_KEYS = ['baselineLabel', 'withPlanLabel'];
const VISUALS = ['moodChart', 'pictogram'];
const PERIODS = ['month', 'quarter', 'year'];
const EMAIL_KEYS = ['placeholder', 'privacyNote'];
const SLUG = /^[a-z][a-zA-Z0-9]{0,31}$/;

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';

/**
 * Steps per docs/contracts.md: question (single|multi|text), info, email.
 * @param {unknown[]} steps
 * @param {string[]} problems
 */
function checkSteps(steps, problems) {
  const slugs = new Set();
  let questions = 0;
  let emails = 0;

  steps.forEach((s, i) => {
    const at = `steps[${i}]`;
    if (!isObject(s)) return problems.push(`${at}: not an object`);
    if (!Number.isInteger(s.order)) problems.push(`${at}.order: not an integer`);
    if (!isText(s.title)) problems.push(`${at}.title: missing`);

    if (s.type === 'question') {
      questions++;
      if (typeof s.slug !== 'string' || !SLUG.test(s.slug)) {
        problems.push(`${at}.slug: must match ${SLUG}`);
      } else if (slugs.has(s.slug)) {
        problems.push(`${at}.slug: duplicate "${s.slug}"`);
      } else {
        slugs.add(s.slug);
      }
      if (s.kind === 'text') {
        if (Array.isArray(s.options) && s.options.length > 0) problems.push(`${at}.options: kind text has no options`);
      } else if (s.kind === 'single' || s.kind === 'multi') {
        if (!Array.isArray(s.options) || s.options.length === 0) {
          problems.push(`${at}.options: expected a non-empty array`);
        } else if (!s.options.every((o) => isObject(o) && isText(o.label) && isText(o.value))) {
          problems.push(`${at}.options: every option needs label and value`);
        }
      } else {
        problems.push(`${at}.kind: must be single|multi|text`);
      }
    } else if (s.type === 'info') {
      for (const key of INFO_KEYS) if (!isText(s[key])) problems.push(`${at}.${key}: missing`);
      if (!VISUALS.includes(s.visual)) {
        problems.push(`${at}.visual: must be ${VISUALS.join('|')}`);
      } else if (s.visual === 'moodChart') {
        for (const key of CHART_KEYS) if (!isText(s[key])) problems.push(`${at}.${key}: missing`);
      } else if (!Number.isInteger(s.pictogramFilled) || s.pictogramFilled < 0 || s.pictogramFilled > 10) {
        problems.push(`${at}.pictogramFilled: must be an integer 0–10`);
      }
    } else if (s.type === 'email') {
      emails++;
      for (const key of EMAIL_KEYS) if (!isText(s[key])) problems.push(`${at}.${key}: missing`);
    } else {
      problems.push(`${at}.type: must be question|info|email`);
    }
  });

  if (questions === 0) problems.push('steps: expected at least one question');
  if (emails !== 1) problems.push(`steps: expected exactly one email step, found ${emails}`);
}

/**
 * @param {unknown} data
 * @returns {string[]} problems; empty means the snapshot is safe to ship
 */
export function checkOnboarding(data) {
  if (!isObject(data)) return ['response is not a JSON object'];
  const problems = [];

  const { steps, plans, copy } = data;
  if (!Array.isArray(steps) || steps.length === 0) {
    problems.push('steps: expected a non-empty array');
  } else {
    checkSteps(steps, problems);
  }

  if (!Array.isArray(plans) || plans.length === 0) {
    problems.push('plans: expected a non-empty array');
  } else {
    plans.forEach((p, i) => {
      const at = `plans[${i}]`;
      if (!isObject(p)) return problems.push(`${at}: not an object`);
      if (!isText(p.name)) problems.push(`${at}.name: missing`);
      if (!isText(p.priceLabel)) problems.push(`${at}.priceLabel: missing`);
      if (!PERIODS.includes(p.period)) problems.push(`${at}.period: must be ${PERIODS.join('|')}`);
      if (!Number.isInteger(p.priceAmount) || p.priceAmount <= 0) problems.push(`${at}.priceAmount: must be a positive integer (minor units)`);
      if (typeof p.currency !== 'string' || !/^[a-z]{3}$/.test(p.currency)) problems.push(`${at}.currency: must be a lower-case ISO code`);
      const id = p.stripePriceId;
      if (typeof id !== 'string' || !id.startsWith('price_')) {
        problems.push(`${at}.stripePriceId: must start with "price_"`);
      } else if (/^price_REPLACE/i.test(id)) {
        problems.push(`${at}.stripePriceId: still the seed placeholder (${id}); set the real Stripe price in Strapi`);
      }
    });
    if (plans.filter((p) => isObject(p) && p.highlighted === true).length > 1) {
      problems.push('plans: more than one plan is highlighted');
    }
  }

  if (!isObject(copy)) {
    problems.push('copy: missing');
  } else {
    for (const key of COPY_KEYS) if (!isText(copy[key])) problems.push(`copy.${key}: missing`);
  }

  return problems;
}
