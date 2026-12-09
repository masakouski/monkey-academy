import { describe, expect, it } from 'vitest';
import fixture from '../src/content/onboarding.json';
import { checkOnboarding } from './content-check.mjs';

const clone = () => structuredClone(fixture);

describe('checkOnboarding', () => {
  it('accepts well-formed content', () => {
    expect(checkOnboarding(clone())).toEqual([]);
  });

  it('rejects a non-object response', () => {
    expect(checkOnboarding(null)).toEqual(['response is not a JSON object']);
    expect(checkOnboarding([])).toEqual(['response is not a JSON object']);
  });

  it('rejects seed placeholder price IDs', () => {
    const data = clone();
    data.plans[0].stripePriceId = 'price_REPLACE_MONTH';
    expect(checkOnboarding(data)).toEqual([expect.stringContaining('still the seed placeholder')]);
  });

  it('rejects IDs that are not Stripe prices', () => {
    const data = clone();
    data.plans[1].stripePriceId = 'prod_123';
    expect(checkOnboarding(data)).toEqual(['plans[1].stripePriceId: must start with "price_"']);
  });

  it('reports empty collections and missing copy', () => {
    const data = clone();
    data.questions = [];
    delete data.copy.ctaLabel;
    expect(checkOnboarding(data)).toEqual([
      'questions: expected a non-empty array',
      'copy.ctaLabel: missing',
    ]);
  });

  it('reports questions without options and plans with two highlights', () => {
    const data = clone();
    data.questions[2].options = [];
    data.plans.forEach((p) => (p.highlighted = true));
    expect(checkOnboarding(data)).toEqual([
      'questions[2].options: expected a non-empty array',
      'plans: more than one plan is highlighted',
    ]);
  });
});
