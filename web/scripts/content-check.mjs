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
];

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';

/**
 * @param {unknown} data
 * @returns {string[]} problems; empty means the snapshot is safe to ship
 */
export function checkOnboarding(data) {
  if (!isObject(data)) return ['response is not a JSON object'];
  const problems = [];

  const { questions, plans, copy } = data;
  if (!Array.isArray(questions) || questions.length === 0) {
    problems.push('questions: expected a non-empty array');
  } else {
    questions.forEach((q, i) => {
      const at = `questions[${i}]`;
      if (!isObject(q)) return problems.push(`${at}: not an object`);
      if (!isText(q.title)) problems.push(`${at}.title: missing`);
      if (!Number.isInteger(q.order)) problems.push(`${at}.order: not an integer`);
      if (q.kind !== 'single' && q.kind !== 'multi') problems.push(`${at}.kind: must be single|multi`);
      if (!Array.isArray(q.options) || q.options.length === 0) {
        problems.push(`${at}.options: expected a non-empty array`);
      } else if (!q.options.every((o) => isObject(o) && isText(o.label) && isText(o.value))) {
        problems.push(`${at}.options: every option needs label and value`);
      }
    });
  }

  if (!Array.isArray(plans) || plans.length === 0) {
    problems.push('plans: expected a non-empty array');
  } else {
    plans.forEach((p, i) => {
      const at = `plans[${i}]`;
      if (!isObject(p)) return problems.push(`${at}: not an object`);
      if (!isText(p.name)) problems.push(`${at}.name: missing`);
      if (!isText(p.priceLabel)) problems.push(`${at}.priceLabel: missing`);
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
