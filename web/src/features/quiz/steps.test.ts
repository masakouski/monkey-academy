import { describe, expect, it } from 'vitest';
import fixture from '../../content/onboarding.json';
import type { EmailStep, InfoStep, OnboardingResponse, QuestionStep } from '../../shared/api/types';
import {
  firstIncompleteStep,
  interpolateName,
  isStepComplete,
  monkeyName,
  progressAt,
} from './steps';
import { isValidEmail, isValidName } from './validation';

const steps = (fixture as OnboardingResponse).steps;
const indexOf = (pred: (s: (typeof steps)[number]) => boolean) => steps.findIndex(pred);
const question = (slug: string) => steps.find((s) => s.type === 'question' && s.slug === slug) as QuestionStep;
const info = steps.find((s) => s.type === 'info') as InfoStep;
const email = steps.find((s) => s.type === 'email') as EmailStep;

const COMPLETE = {
  species: ['capuchin'],
  sex: ['female'],
  name: ['Banana'],
  age: ['adult'],
  temperament: ['calm'],
  problems: ['nibbles'],
  goals: ['recall'],
  dailyTime: ['10'],
};

describe('progressAt', () => {
  it('counts question and email steps only (9 in the fixture)', () => {
    expect(progressAt(steps, 0)).toEqual({ current: 1, total: 9 });
  });

  it('skips the info screen in the counter', () => {
    const infoIdx = indexOf((s) => s.type === 'info');
    expect(progressAt(steps, infoIdx - 1)).toEqual({ current: 6, total: 9 });
    expect(progressAt(steps, infoIdx)).toBeNull();
    expect(progressAt(steps, infoIdx + 1)).toEqual({ current: 7, total: 9 });
  });

  it('ends on the email step as 9 of 9', () => {
    expect(progressAt(steps, steps.length - 1)).toEqual({ current: 9, total: 9 });
  });
});

describe('isStepComplete (Next enabled rules)', () => {
  it('single / multi questions need at least one option', () => {
    expect(isStepComplete(question('species'), {}, '')).toBe(false);
    expect(isStepComplete(question('species'), { species: [] }, '')).toBe(false);
    expect(isStepComplete(question('species'), { species: ['capuchin'] }, '')).toBe(true);
    expect(isStepComplete(question('problems'), { problems: ['nibbles', 'screeching'] }, '')).toBe(true);
  });

  it('the text question needs a valid name', () => {
    expect(isStepComplete(question('name'), {}, '')).toBe(false);
    expect(isStepComplete(question('name'), { name: ['   '] }, '')).toBe(false);
    expect(isStepComplete(question('name'), { name: [' Banana '] }, '')).toBe(true);
  });

  it('info steps are always complete', () => {
    expect(isStepComplete(info, {}, '')).toBe(true);
  });

  it('the email step needs a valid email', () => {
    expect(isStepComplete(email, {}, 'nope')).toBe(false);
    expect(isStepComplete(email, {}, 'kim@example.com')).toBe(true);
  });
});

describe('firstIncompleteStep', () => {
  it('points at the first unanswered step', () => {
    expect(firstIncompleteStep(steps, {}, '')).toBe(0);
    const { name: _name, ...noName } = COMPLETE;
    expect(firstIncompleteStep(steps, noName, 'kim@example.com')).toBe(indexOf((s) => s.type === 'question' && s.slug === 'name'));
  });

  it('points at the email step when only the email is missing, and -1 when complete', () => {
    expect(firstIncompleteStep(steps, COMPLETE, '')).toBe(steps.length - 1);
    expect(firstIncompleteStep(steps, COMPLETE, 'kim@example.com')).toBe(-1);
  });
});

describe('{name} interpolation', () => {
  it('replaces every token with the name', () => {
    expect(interpolateName('How old is {name}? {name}!', 'Banana')).toBe('How old is Banana? Banana!');
  });

  it('falls back to "your monkey", capitalised at the start', () => {
    expect(interpolateName("Where should we send {name}'s plan?", null)).toBe(
      "Where should we send your monkey's plan?",
    );
    expect(interpolateName('{name} is ready', null)).toBe('Your monkey is ready');
  });

  it('leaves titles without the token alone', () => {
    expect(interpolateName('What causes chaos at home?', 'Banana')).toBe('What causes chaos at home?');
  });

  it('monkeyName returns the trimmed valid name or null', () => {
    expect(monkeyName({ name: ['  Banana  '] })).toBe('Banana');
    expect(monkeyName({ name: [' banana'] })).toBe('Banana');
    expect(monkeyName({ name: ['mcKenzie'] })).toBe('McKenzie');
    expect(monkeyName({ name: [''] })).toBeNull();
    expect(monkeyName({ name: ['x'.repeat(21)] })).toBeNull();
    expect(monkeyName({})).toBeNull();
  });
});

describe('validation', () => {
  it.each([
    ['Banana', true],
    ['  Mo  ', true],
    ['x'.repeat(20), true],
    ['x'.repeat(21), false],
    ['', false],
    ['   ', false],
  ])('isValidName(%j) → %s', (value, ok) => {
    expect(isValidName(value)).toBe(ok);
  });

  it.each([
    ['kim@example.com', true],
    ['  kim@example.co.uk  ', true],
    ['a.b+tag@sub.domain.io', true],
    ['kim@example', false],
    ['kim@@example.com', false],
    ['kim @example.com', false],
    ['@example.com', false],
    ['kim@.com', false],
    ['kim@example.', false],
    ['', false],
    [`${'a'.repeat(243)}@example.com`, false], // 255 chars
  ])('isValidEmail(%j) → %s', (value, ok) => {
    expect(isValidEmail(value)).toBe(ok);
  });

  it('accepts an email of exactly 254 chars', () => {
    expect(isValidEmail(`${'a'.repeat(242)}@example.com`)).toBe(true);
  });
});
