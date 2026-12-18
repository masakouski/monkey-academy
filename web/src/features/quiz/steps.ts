import type { Step } from '../../shared/api/types';
import { isValidEmail, isValidName, normalizeName } from './validation';

export type Answers = Record<string, string[]>;

/** Slug of the text question whose answer fills the `{name}` token. */
export const NAME_SLUG = 'name';
export const NAME_FALLBACK = 'your monkey';

/** Question and email steps count in the progress bar; info screens don't. */
export const isCountedStep = (step: Step): boolean => step.type !== 'info';

export type Progress = { current: number; total: number };

/** 1-based position among counted steps, or null on an info step (the bar is hidden there). */
export function progressAt(steps: Step[], index: number): Progress | null {
  const step = steps[index];
  if (!step || !isCountedStep(step)) return null;
  const total = steps.filter(isCountedStep).length;
  const current = steps.slice(0, index + 1).filter(isCountedStep).length;
  return { current, total };
}

/** Can the user leave this step with Next? */
export function isStepComplete(step: Step, answers: Answers, email: string): boolean {
  switch (step.type) {
    case 'info':
      return true;
    case 'email':
      return isValidEmail(email);
    case 'question':
      return step.kind === 'text'
        ? isValidName(answers[step.slug]?.[0])
        : (answers[step.slug]?.length ?? 0) > 0;
  }
}

/** Index of the first step that still needs input, or -1 when the funnel is complete. */
export function firstIncompleteStep(steps: Step[], answers: Answers, email: string): number {
  return steps.findIndex((s) => !isStepComplete(s, answers, email));
}

/** The monkey's name when a valid one was entered, else null. */
export function monkeyName(answers: Answers): string | null {
  const raw = answers[NAME_SLUG]?.[0];
  return isValidName(raw) ? normalizeName(raw) : null;
}

/** Replaces every `{name}` with the monkey's name (fallback "your monkey", capitalised at the start). */
export function interpolateName(text: string, name: string | null): string {
  return text.replace(/\{name\}/g, (_token, offset: number) => {
    if (name) return name;
    return offset === 0 ? NAME_FALLBACK[0].toUpperCase() + NAME_FALLBACK.slice(1) : NAME_FALLBACK;
  });
}
