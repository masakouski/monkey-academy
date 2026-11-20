import type { Plan, Question } from '../../shared/api/types';

/** Contract: question order 1 = species, 4 = goals. */
export const SPECIES_ORDER = 1;
export const GOALS_ORDER = 4;

const withArticle = (noun: string) => (/^[aeiou]/i.test(noun) ? `an ${noun}` : `a ${noun}`);

/** "Plan for a capuchin, 3 goals" — built from option labels so CMS copy changes flow through. */
export function summarizeAnswers(questions: Question[], answers: Record<string, string[]>): string {
  const speciesQ = questions.find((q) => q.order === SPECIES_ORDER);
  const speciesValue = answers[String(SPECIES_ORDER)]?.[0];
  const speciesLabel =
    speciesQ?.options.find((o) => o.value === speciesValue)?.label.toLowerCase() ?? speciesValue;

  const goals = answers[String(GOALS_ORDER)]?.length ?? 0;

  const parts = [speciesLabel ? `Plan for ${withArticle(speciesLabel)}` : 'Plan for your monkey'];
  if (goals > 0) parts.push(`${goals} ${goals === 1 ? 'goal' : 'goals'}`);
  return parts.join(', ');
}

/** True when every question has at least one selected value. */
export function isQuizComplete(questions: Question[], answers: Record<string, string[]>): boolean {
  return questions.every((q) => (answers[String(q.order)]?.length ?? 0) > 0);
}

/** Explicit choice if still valid, else the highlighted plan, else the first one. */
export function resolveSelectedPlan(plans: Plan[], selectedPlanId: string | null): Plan | undefined {
  return (
    plans.find((p) => p.documentId === selectedPlanId) ??
    plans.find((p) => p.highlighted) ??
    plans[0]
  );
}
