import { beforeEach, describe, expect, it } from 'vitest';
import { migrateQuizState, newFunnelUserId, QUIZ_STORAGE_KEY, QUIZ_STORE_VERSION, useQuiz } from './store';

const get = () => useQuiz.getState();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('quiz store', () => {
  beforeEach(() => {
    get().reset();
    localStorage.clear();
  });

  it('starts at step 0 with no answers, no email, consent off, no plan and no gift', () => {
    expect(get()).toMatchObject({
      step: 0,
      answers: {},
      email: '',
      marketingConsent: false,
      selectedPlanId: null,
      giftTier: null,
    });
  });

  describe('setGiftTier', () => {
    it('stores the first tier and never re-rolls', () => {
      get().setGiftTier(15);
      get().setGiftTier(20);
      expect(get().giftTier).toBe(15);
    });

    it('ignores values outside the tier list', () => {
      get().setGiftTier(50 as never);
      expect(get().giftTier).toBeNull();
    });

    it('is persisted and cleared by reset', () => {
      get().setGiftTier(20);
      expect(JSON.parse(localStorage.getItem(QUIZ_STORAGE_KEY) ?? '{}').state.giftTier).toBe(20);
      get().reset();
      expect(get().giftTier).toBeNull();
    });

    it('rehydrates the stored tier, dropping a tampered one', async () => {
      localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify({ version: 3, state: { giftTier: 20 } }));
      await useQuiz.persist.rehydrate();
      expect(get().giftTier).toBe(20);
      localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify({ version: 3, state: { giftTier: 90 } }));
      await useQuiz.persist.rehydrate();
      expect(get().giftTier).toBeNull();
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

  it('persists data (not actions) to localStorage with version 3', () => {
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
      giftTier: null,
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

describe('persist migration → v3', () => {
  it('v2 → v3 keeps everything and adds giftTier: null', () => {
    const v2 = { step: 4, answers: { species: ['capuchin'] }, email: 'kim@example.com', selectedPlanId: 'p' };
    expect(migrateQuizState(v2, 2)).toEqual({ ...v2, giftTier: null });
  });

  it('v1 still migrates all the way (slug keys, new id, no gift)', () => {
    const migrated = migrateQuizState({ step: 2, answers: { '1': ['marmoset'] } }, 1);
    expect(migrated).toMatchObject({ step: 0, answers: { species: ['marmoset'] }, giftTier: null });
    expect(migrated.funnelUserId).toMatch(UUID);
  });

  it('rehydrates a stored v2 entry through the store', async () => {
    localStorage.setItem(
      QUIZ_STORAGE_KEY,
      JSON.stringify({ version: 2, state: { step: 3, answers: { species: ['chimpanzee'] }, email: 'a@b.co' } }),
    );
    await useQuiz.persist.rehydrate();
    expect(get()).toMatchObject({ step: 3, answers: { species: ['chimpanzee'] }, email: 'a@b.co', giftTier: null });
  });
});

describe('newFunnelUserId', () => {
  it('returns distinct v4 UUIDs', () => {
    const a = newFunnelUserId();
    expect(a).toMatch(UUID);
    expect(newFunnelUserId()).not.toBe(a);
  });
});
