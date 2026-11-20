import { describe, expect, it } from 'vitest';
import fixture from '../../content/onboarding.json';
import type { OnboardingResponse } from '../../shared/api/types';
import { isQuizComplete, resolveSelectedPlan, summarizeAnswers } from './summary';

const data = fixture as OnboardingResponse;

describe('summarizeAnswers', () => {
  it('names the species and counts goals', () => {
    const text = summarizeAnswers(data.questions, { '1': ['capuchin'], '4': ['recall', 'tricks', 'tidy-up'] });
    expect(text).toBe('Plan for a capuchin, 3 goals');
  });

  it('uses singular for one goal', () => {
    expect(summarizeAnswers(data.questions, { '1': ['marmoset'], '4': ['recall'] })).toBe(
      'Plan for a marmoset, 1 goal',
    );
  });

  it('falls back when species is missing', () => {
    expect(summarizeAnswers(data.questions, {})).toBe('Plan for your monkey');
  });
});

describe('isQuizComplete', () => {
  it('requires an answer for every question', () => {
    expect(isQuizComplete(data.questions, { '1': ['capuchin'] })).toBe(false);
    expect(
      isQuizComplete(data.questions, { '1': ['capuchin'], '2': ['adult'], '3': ['nibbles'], '4': ['recall'] }),
    ).toBe(true);
  });
});

describe('resolveSelectedPlan', () => {
  it('defaults to the highlighted plan', () => {
    expect(resolveSelectedPlan(data.plans, null)?.highlighted).toBe(true);
  });

  it('honours a valid explicit choice and ignores a stale one', () => {
    expect(resolveSelectedPlan(data.plans, 'fixture-plan-monthly')?.documentId).toBe('fixture-plan-monthly');
    expect(resolveSelectedPlan(data.plans, 'gone')?.documentId).toBe('fixture-plan-yearly');
  });
});
