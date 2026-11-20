import { beforeEach, describe, expect, it } from 'vitest';
import { QUIZ_STORAGE_KEY, useQuiz } from './store';

const get = () => useQuiz.getState();

describe('quiz store', () => {
  beforeEach(() => {
    get().reset();
    localStorage.clear();
  });

  it('starts at step 0 with no answers and no plan', () => {
    expect(get().step).toBe(0);
    expect(get().answers).toEqual({});
    expect(get().selectedPlanId).toBeNull();
  });

  describe('answer', () => {
    it('stores values under the question order as a string key', () => {
      get().answer(1, ['capuchin']);
      get().answer('3', ['screeching', 'nibbles']);
      expect(get().answers).toEqual({ '1': ['capuchin'], '3': ['screeching', 'nibbles'] });
    });

    it('replaces a previous answer for the same question', () => {
      get().answer(1, ['capuchin']);
      get().answer(1, ['marmoset']);
      expect(get().answers['1']).toEqual(['marmoset']);
    });

    it('does not keep a reference to the caller array', () => {
      const values = ['recall'];
      get().answer(4, values);
      values.push('tricks');
      expect(get().answers['4']).toEqual(['recall']);
    });
  });

  describe('next / back', () => {
    it('next advances one step', () => {
      get().next();
      get().next();
      expect(get().step).toBe(2);
    });

    it('next clamps to the last step when the total is known', () => {
      for (let i = 0; i < 10; i++) get().next(4);
      expect(get().step).toBe(3);
    });

    it('back goes one step back and never below 0', () => {
      get().next();
      get().back();
      expect(get().step).toBe(0);
      get().back();
      expect(get().step).toBe(0);
    });

    it('keeps answers when moving between steps', () => {
      get().answer(1, ['chimpanzee']);
      get().next();
      get().back();
      expect(get().answers['1']).toEqual(['chimpanzee']);
    });
  });

  it('selectPlan stores the plan id', () => {
    get().selectPlan('plan-yearly');
    expect(get().selectedPlanId).toBe('plan-yearly');
  });

  it('reset clears step, answers and plan', () => {
    get().answer(1, ['capuchin']);
    get().next();
    get().selectPlan('plan-yearly');
    get().reset();
    expect(get()).toMatchObject({ step: 0, answers: {}, selectedPlanId: null });
  });

  it('persists data (not actions) to localStorage', () => {
    get().answer(2, ['adult']);
    get().next();
    const saved = JSON.parse(localStorage.getItem(QUIZ_STORAGE_KEY) ?? '{}');
    expect(saved.state).toEqual({ step: 1, answers: { '2': ['adult'] }, selectedPlanId: null });
  });
});
