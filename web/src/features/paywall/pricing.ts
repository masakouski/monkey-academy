import type { Plan } from '../../shared/api/types';

export const PERIOD_MONTHS: Record<Plan['period'], number> = { month: 1, quarter: 3, year: 12 };

/** "1 month", "3 months", "12 months". */
export function periodLabel(period: Plan['period']): string {
  const months = PERIOD_MONTHS[period] ?? 1;
  return months === 1 ? '1 month' : `${months} months`;
}

/** "every month", "every 3 months". */
export function everyLabel(period: Plan['period']): string {
  const months = PERIOD_MONTHS[period] ?? 1;
  return months === 1 ? 'every month' : `every ${months} months`;
}

/** Content pulled before `priceAmount` existed has none: callers then hide the computed lines. */
export const hasAmount = (plan: Plan): boolean =>
  Number.isInteger(plan.priceAmount) && plan.priceAmount >= 0 && typeof plan.currency === 'string' && plan.currency !== '';

/** Minor units → "$8.33". Assumes a 2-decimal currency (USD in this project). */
export function formatMoney(amountMinor: number, currency: string): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format(
    amountMinor / 100,
  );
}

/** Per-month equivalent in minor units, rounded to the cent: 2499 / 3 → 833. */
export function perMonthAmount(plan: Pick<Plan, 'priceAmount' | 'period'>): number {
  return Math.round(plan.priceAmount / (PERIOD_MONTHS[plan.period] ?? 1));
}

/** First payment with the gift: amount × (100 − tier) / 100, rounded to the cent. 2499 at 15% → 2124. */
export function discountedAmount(amountMinor: number, tierPercent: number): number {
  return Math.round((amountMinor * (100 - tierPercent)) / 100);
}

/** "then $24.99 every 3 months" — the coupon is `duration: once`, renewals are at the regular price. */
export function renewalText(plan: Plan): string {
  return `then ${formatMoney(plan.priceAmount, plan.currency)} ${everyLabel(plan.period)}`;
}
