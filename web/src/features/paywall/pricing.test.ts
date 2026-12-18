import { describe, expect, it } from 'vitest';
import fixture from '../../content/onboarding.json';
import type { OnboardingResponse, Plan } from '../../shared/api/types';
import {
  discountedAmount,
  everyLabel,
  formatMoney,
  hasAmount,
  perMonthAmount,
  periodLabel,
  renewalText,
} from './pricing';

const plans = (fixture as OnboardingResponse).plans;
const byPeriod = (period: Plan['period']) => plans.find((p) => p.period === period)!;

describe('pricing helpers', () => {
  it('labels periods in months', () => {
    expect(['month', 'quarter', 'year'].map((p) => periodLabel(p as Plan['period']))).toEqual([
      '1 month',
      '3 months',
      '12 months',
    ]);
    expect(everyLabel('month')).toBe('every month');
    expect(everyLabel('quarter')).toBe('every 3 months');
  });

  it('formats minor units with the currency', () => {
    expect(formatMoney(2499, 'usd')).toBe('$24.99');
    expect(formatMoney(833, 'usd')).toBe('$8.33');
    expect(formatMoney(5000, 'eur')).toBe('€50.00');
  });

  it('computes the per-month equivalent, rounded to the cent', () => {
    expect(perMonthAmount(byPeriod('month'))).toBe(999);
    expect(perMonthAmount(byPeriod('quarter'))).toBe(833); // 2499 / 3 = 833.0
    expect(perMonthAmount(byPeriod('year'))).toBe(500); // 5999 / 12 = 499.9
    expect(perMonthAmount({ priceAmount: 2500, period: 'quarter' })).toBe(833); // 833.33
    expect(perMonthAmount({ priceAmount: 2501, period: 'quarter' })).toBe(834); // 833.67
  });

  it('discounts the first payment by the gift tier, rounded to the cent', () => {
    expect(discountedAmount(999, 10)).toBe(899); // 899.1
    expect(discountedAmount(2499, 15)).toBe(2124); // 2124.15
    expect(discountedAmount(5999, 20)).toBe(4799); // 4799.2
    expect(discountedAmount(999, 15)).toBe(849); // 849.15
    expect(discountedAmount(1000, 15)).toBe(850);
  });

  it('describes the renewal at the regular price', () => {
    expect(renewalText(byPeriod('month'))).toBe('then $9.99 every month');
    expect(renewalText(byPeriod('quarter'))).toBe('then $24.99 every 3 months');
    expect(renewalText(byPeriod('year'))).toBe('then $59.99 every 12 months');
  });

  it('detects plans pulled before priceAmount/currency existed', () => {
    expect(plans.every(hasAmount)).toBe(true);
    const legacy = { ...plans[0], priceAmount: undefined, currency: undefined } as unknown as Plan;
    expect(hasAmount(legacy)).toBe(false);
  });
});
