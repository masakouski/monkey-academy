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
    data.steps = [];
    delete data.copy.ctaLabel;
    expect(checkOnboarding(data)).toEqual([
      'steps: expected a non-empty array',
      'copy.ctaLabel: missing',
    ]);
  });

  it('reports choice questions without options and plans with two highlights', () => {
    const data = clone();
    data.steps[0].options = [];
    data.plans.forEach((p) => (p.highlighted = true));
    expect(checkOnboarding(data)).toEqual([
      'steps[0].options: expected a non-empty array',
      'plans: more than one plan is highlighted',
    ]);
  });

  it('rejects bad and duplicate slugs', () => {
    const data = clone();
    data.steps[0].slug = '1';
    data.steps[1].slug = 'age';
    expect(checkOnboarding(data)).toEqual([
      expect.stringMatching(/^steps\[0\]\.slug: must match/),
      'steps[3].slug: duplicate "age"',
    ]);
  });

  it('rejects options on a text question and unknown kinds', () => {
    const data = clone();
    const name = data.steps.findIndex((s) => s.kind === 'text');
    data.steps[name].options = [{ label: 'x', value: 'x' }];
    data.steps[0].kind = 'slider';
    expect(checkOnboarding(data)).toEqual([
      'steps[0].kind: must be single|multi|text',
      `steps[${name}].options: kind text has no options`,
    ]);
  });

  it('requires exactly one email step and at least one question', () => {
    const data = clone();
    data.steps = data.steps.filter((s) => s.type === 'info');
    expect(checkOnboarding(data)).toEqual([
      'steps: expected at least one question',
      'steps: expected exactly one email step, found 0',
    ]);
    const twoEmails = clone();
    twoEmails.steps.push(structuredClone(twoEmails.steps.at(-1)));
    expect(checkOnboarding(twoEmails)).toEqual(['steps: expected exactly one email step, found 2']);
  });

  it('reports missing info and email texts and unknown step types', () => {
    const data = clone();
    const info = data.steps.findIndex((s) => s.type === 'info');
    const email = data.steps.findIndex((s) => s.type === 'email');
    delete data.steps[info].footnote;
    data.steps[email].privacyNote = ' ';
    data.steps.push({ type: 'video', order: 100, title: 'x' });
    expect(checkOnboarding(data)).toEqual([
      `steps[${info}].footnote: missing`,
      `steps[${email}].privacyNote: missing`,
      `steps[${data.steps.length - 1}].type: must be question|info|email`,
    ]);
  });

  it('checks info visuals: chart legends only for moodChart, pictogramFilled 0–10', () => {
    const data = clone();
    const pic = data.steps.findIndex((s) => s.visual === 'pictogram');
    const chart = data.steps.findIndex((s) => s.visual === 'moodChart');
    expect(data.steps[pic].baselineLabel).toBe(''); // allowed: the pictogram has no legend
    data.steps[pic].pictogramFilled = 11;
    data.steps[chart].withPlanLabel = '';
    expect(checkOnboarding(data)).toEqual([
      `steps[${pic}].pictogramFilled: must be an integer 0–10`,
      `steps[${chart}].withPlanLabel: missing`,
    ]);
    data.steps[chart].visual = 'pie';
    expect(checkOnboarding(data)).toContain(`steps[${chart}].visual: must be moodChart|pictogram`);
  });

  it('checks plan period, amount and currency', () => {
    const data = clone();
    data.plans[0].period = 'week';
    data.plans[1].priceAmount = 24.99;
    data.plans[2].currency = 'USD';
    expect(checkOnboarding(data)).toEqual([
      'plans[0].period: must be month|quarter|year',
      'plans[1].priceAmount: must be a positive integer (minor units)',
      'plans[2].currency: must be a lower-case ISO code',
    ]);
  });

  it('requires the gift and demo-end copy', () => {
    const data = clone();
    delete data.copy.giftResultTitle;
    data.copy.demoEndText = '';
    expect(checkOnboarding(data)).toEqual(['copy.demoEndText: missing', 'copy.giftResultTitle: missing']);
  });
});
