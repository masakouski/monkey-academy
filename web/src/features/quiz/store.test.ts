import { beforeEach, describe, expect, it } from 'vitest';
import { migrateQuizState, newFunnelUserId, QUIZ_STORAGE_KEY, QUIZ_STORE_VERSION, useQuiz } from './store';

const get = () => useQuiz.getState();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('quiz store', () => {
  beforeEach(() => {
    get().reset();
    localStorage.clear();
  });

  it('starts at step 0 with no answers, no email, consent off and no plan', () => {
    expect(get()).toMatchObject({
      step: 0,
      answers: {},
      email: '',
      marketingConsent: false,
      selectedPlanId: null,
    });
  });

  it('has a UUID funnel user id from the first load', () => {
    expect(get().funnelUserId).toMatch(UUID);
  });

  describe('answer', () => {
    it('stores values under the question slug', () => {
      get().answer('species', ['capuchin']);
      get().answer('problems', ['screeching', 'nibbles']);
      expect(get().answers).toEqual({ species: ['capuchin'], problems: ['screeching', 'nibbles'] });
    });

    it('replaces a previous answer for the same question', () => {
      get().answer('species', ['capuchin']);
      get().answer('species', ['marmoset']);
      expect(get().answers.species).toEqual(['marmoset']);
    });

    it('does not keep a reference to the caller array', () => {
      const values = ['recall'];
      get().answer('goals', values);
      values.push('tricks');
      expect(get().answers.goals).toEqual(['recall']);
    });
  });

  it('setEmail and setMarketingConsent store the values', () => {
    get().setEmail('kim@example.com');
    get().setMarketingConsent(true);
    expect(get()).toMatchObject({ email: 'kim@example.com', marketingConsent: true });
  });

  describe('next / back / goTo', () => {
    it('next advances one step', () => {
      get().next();
      get().next();
      expect(get().step).toBe(2);
    });

    it('next clamps to the last step when the total is known', () => {
      for (let i = 0; i < 12; i++) get().next(10);
      expect(get().step).toBe(9);
    });

    it('back goes one step back and never below 0', () => {
      get().next();
      get().back();
      expect(get().step).toBe(0);
      get().back();
      expect(get().step).toBe(0);
    });

    it('goTo jumps to a step and never below 0', () => {
      get().goTo(5);
      expect(get().step).toBe(5);
      get().goTo(-3);
      expect(get().step).toBe(0);
    });

    it('keeps answers when moving between steps', () => {
      get().answer('species', ['chimpanzee']);
      get().next();
      get().back();
      expect(get().answers.species).toEqual(['chimpanzee']);
    });
  });

  it('selectPlan stores the plan id', () => {
    get().selectPlan('plan-yearly');
    expect(get().selectedPlanId).toBe('plan-yearly');
  });

  it('reset clears the quiz incl. the email, but keeps the funnel user id', () => {
    const id = get().funnelUserId;
    get().answer('species', ['capuchin']);
    get().setEmail('kim@example.com');
    get().setMarketingConsent(true);
    get().next();
    get().selectPlan('plan-yearly');
    get().reset();
    expect(get()).toMatchObject({
      step: 0,
      answers: {},
      email: '',
      marketingConsent: false,
      selectedPlanId: null,
      funnelUserId: id,
    });
  });

  it('persists data (not actions) to localStorage with version 2', () => {
    get().answer('age', ['adult']);
    get().setEmail('kim@example.com');
    get().next();
    const saved = JSON.parse(localStorage.getItem(QUIZ_STORAGE_KEY) ?? '{}');
    expect(saved.version).toBe(QUIZ_STORE_VERSION);
    expect(saved.state).toEqual({
      step: 1,
      answers: { age: ['adult'] },
      email: 'kim@example.com',
      marketingConsent: false,
      funnelUserId: get().funnelUserId,
      selectedPlanId: null,
    });
  });
});

describe('persist migration v1 → v2', () => {
  it('maps order keys to slugs, resets the step and adds the new fields', () => {
    const v1 = {
      step: 3,
      answers: { '1': ['capuchin'], '2': ['adult'], '3': ['nibbles'], '4': ['recall', 'tricks'], '9': ['x'] },
      selectedPlanId: 'plan-yearly',
    };
    const migrated = migrateQuizState(v1, 1);
    expect(migrated).toMatchObject({
      step: 0,
      answers: { species: ['capuchin'], age: ['adult'], problems: ['nibbles'], goals: ['recall', 'tricks'] },
      email: '',
      marketingConsent: false,
      selectedPlanId: 'plan-yearly',
    });
    expect(migrated.funnelUserId).toMatch(UUID);
  });

  it('survives an empty v1 state', () => {
    expect(migrateQuizState(undefined, 1)).toMatchObject({ step: 0, answers: {}, selectedPlanId: null });
  });

  it('rehydrates a stored v1 entry through the store', async () => {
    localStorage.setItem(
      QUIZ_STORAGE_KEY,
      JSON.stringify({ version: 1, state: { step: 2, answers: { '1': ['marmoset'] }, selectedPlanId: null } }),
    );
    await useQuiz.persist.rehydrate();
    expect(get()).toMatchObject({ step: 0, answers: { species: ['marmoset'] }, email: '', marketingConsent: false });
    expect(get().funnelUserId).toMatch(UUID);
  });

  it('replaces a corrupted funnel user id on rehydrate', async () => {
    localStorage.setItem(
      QUIZ_STORAGE_KEY,
      JSON.stringify({ version: 2, state: { step: 0, answers: {}, funnelUserId: 'not-a-uuid' } }),
    );
    await useQuiz.persist.rehydrate();
    expect(get().funnelUserId).toMatch(UUID);
  });
});

describe('newFunnelUserId', () => {
  it('returns distinct v4 UUIDs', () => {
    const a = newFunnelUserId();
    expect(a).toMatch(UUID);
    expect(newFunnelUserId()).not.toBe(a);
  });
});
