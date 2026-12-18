import { describe, expect, it } from 'vitest';
import fixture from '../../content/onboarding.json';
import type { OnboardingResponse } from '../../shared/api/types';
import { isQuizComplete, resolveSelectedPlan, summarizeAnswers } from './summary';

const data = fixture as OnboardingResponse;

const steps = data.steps;

describe('summarizeAnswers (by slug)', () => {
  it('names the monkey, sex and species and counts goals', () => {
    const text = summarizeAnswers(steps, {
      name: ['Banana'],
      sex: ['female'],
      species: ['capuchin'],
      goals: ['recall', 'tricks', 'tidy-up'],
    });
    expect(text).toBe("Banana's plan: a female capuchin, 3 goals");
  });

  it('uses singular for one goal and "an" before a vowel', () => {
    expect(summarizeAnswers(steps, { name: ['Mo'], species: ['chimpanzee'], goals: ['recall'] })).toBe(
      "Mo's plan: a chimpanzee, 1 goal",
    );
    expect(summarizeAnswers(steps, { sex: ['male'], species: ['capuchin'] })).toBe(
      "Your monkey's plan: a male capuchin",
    );
    expect(summarizeAnswers(steps, { species: ['orangutan'] })).toBe("Your monkey's plan: an orangutan");
  });

  it('handles a missing name, sex or species gracefully', () => {
    expect(summarizeAnswers(steps, {})).toBe("Your monkey's plan");
    expect(summarizeAnswers(steps, { name: ['  '], goals: ['recall', 'tricks'] })).toBe("Your monkey's plan: 2 goals");
    expect(summarizeAnswers(steps, { sex: ['female'] })).toBe("Your monkey's plan: a female monkey");
    expect(summarizeAnswers(steps, { name: ['Banana'] })).toBe("Banana's plan");
  });

  it('builds the species from the option label (short form)', () => {
    const custom = structuredClone(steps);
    const species = custom.find((s) => s.type === 'question' && s.slug === 'species');
    if (species?.type === 'question') species.options[0].label = 'Capuchin, the tiny genius';
    expect(summarizeAnswers(custom, { species: ['capuchin'] })).toBe("Your monkey's plan: a capuchin");
  });
});

describe('isQuizComplete', () => {
  const all = {
    species: ['capuchin'],
    sex: ['female'],
    name: ['Banana'],
    age: ['adult'],
    temperament: ['calm'],
    problems: ['nibbles'],
    goals: ['recall'],
    dailyTime: ['10'],
  };

  it('requires every question step and a valid email', () => {
    expect(isQuizComplete(steps, { species: ['capuchin'] }, 'kim@example.com')).toBe(false);
    expect(isQuizComplete(steps, all, '')).toBe(false);
    expect(isQuizComplete(steps, all, 'kim@example')).toBe(false);
    expect(isQuizComplete(steps, { ...all, name: [' '] }, 'kim@example.com')).toBe(false);
    expect(isQuizComplete(steps, all, 'kim@example.com')).toBe(true);
  });
});

describe('resolveSelectedPlan', () => {
  it('defaults to the highlighted plan', () => {
    expect(resolveSelectedPlan(data.plans, null)?.highlighted).toBe(true);
  });

  it('honours a valid explicit choice and ignores a stale one', () => {
    expect(resolveSelectedPlan(data.plans, 'fixture-plan-monthly')?.documentId).toBe('fixture-plan-monthly');
    expect(resolveSelectedPlan(data.plans, 'gone')?.documentId).toBe('fixture-plan-quarterly');
  });
});
