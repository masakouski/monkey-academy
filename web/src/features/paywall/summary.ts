import type { Plan, QuestionStep, Step } from '../../shared/api/types';
import { firstIncompleteStep, monkeyName, type Answers } from '../quiz/steps';

/** Contract slugs (docs/contracts.md) — answers are keyed by these, never by `order`. */
export const SPECIES_SLUG = 'species';
export const SEX_SLUG = 'sex';
export const GOALS_SLUG = 'goals';

/** Contract values for `sex`; adjectives read better than option labels like "Girl". */
const SEX_WORDS: Record<string, string> = { male: 'male', female: 'female' };

const withArticle = (phrase: string) => (/^[aeiou]/i.test(phrase) ? `an ${phrase}` : `a ${phrase}`);

const questionBySlug = (steps: Step[], slug: string): QuestionStep | undefined =>
  steps.find((s): s is QuestionStep => s.type === 'question' && s.slug === slug);

/** Short noun from an option label: "Capuchin, the tiny genius" → "capuchin". */
function optionNoun(steps: Step[], slug: string, value: string | undefined): string | undefined {
  if (!value) return undefined;
  const label = questionBySlug(steps, slug)?.options.find((o) => o.value === value)?.label ?? value;
  return label.split(/[,(—–]/)[0].trim().toLowerCase() || undefined;
}

/**
 * "Banana's plan: a female capuchin, 3 goals" — built from option labels so CMS copy changes flow through.
 * Every part is optional: missing name → "Your monkey's plan", missing sex/species/goals are skipped.
 */
export function summarizeAnswers(steps: Step[], answers: Answers): string {
  const name = monkeyName(answers);
  const prefix = name ? `${name}'s plan` : "Your monkey's plan";

  const sexValue = answers[SEX_SLUG]?.[0];
  const sex = sexValue ? (SEX_WORDS[sexValue] ?? optionNoun(steps, SEX_SLUG, sexValue)) : undefined;
  const species = optionNoun(steps, SPECIES_SLUG, answers[SPECIES_SLUG]?.[0]);
  const who = [sex, species ?? (sex ? 'monkey' : undefined)].filter(Boolean).join(' ');

  const goals = answers[GOALS_SLUG]?.length ?? 0;

  const parts: string[] = [];
  if (who) parts.push(withArticle(who));
  if (goals > 0) parts.push(`${goals} ${goals === 1 ? 'goal' : 'goals'}`);
  return parts.length > 0 ? `${prefix}: ${parts.join(', ')}` : prefix;
}

/** Every question answered (text = valid name) and a valid email. */
export function isQuizComplete(steps: Step[], answers: Answers, email: string): boolean {
  return firstIncompleteStep(steps, answers, email) === -1;
}

/** Explicit choice if still valid, else the highlighted plan, else the first one. */
export function resolveSelectedPlan(plans: Plan[], selectedPlanId: string | null): Plan | undefined {
  return (
    plans.find((p) => p.documentId === selectedPlanId) ??
    plans.find((p) => p.highlighted) ??
    plans[0]
  );
}
