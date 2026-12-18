import type { InfoStep } from '../../shared/api/types';

export const PICTOGRAM_TOTAL = 10;

/** CMS value → 0..10 whole heads (null, NaN or out of range never break the drawing). */
export const clampFilled = (value: number | null | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(PICTOGRAM_TOTAL, Math.round(value))) : 0;

export function chartLabel(step: InfoStep): string {
  const plan = step.withPlanLabel ? `the "${step.withPlanLabel}" line` : 'one line';
  const baseline = step.baselineLabel ? `the "${step.baselineLabel}" line` : 'the other';
  return `Illustrative chart over 8 weeks: ${plan} climbs steadily, while ${baseline} stays flat. ${step.footnote}`;
}

/** "7 of 10 monkey owners deal with the same chaos. Illustrative data…" */
export function pictogramLabel(step: InfoStep): string {
  const n = clampFilled(step.pictogramFilled);
  const what = step.statLabel || 'monkey heads are highlighted';
  return `${n} of ${PICTOGRAM_TOTAL} ${what}. ${step.footnote}`.trim();
}
