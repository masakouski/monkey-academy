import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { isGiftTier, type GiftTier } from '../gift/giftTier';
import type { Answers } from './steps';

export type { Answers } from './steps';

type QuizData = {
  /** Zero-based index into the sorted `steps` list (question, info and email steps). */
  step: number;
  /** Key = question slug, value = selected option values; kind 'text' = [name] (contract shape). */
  answers: Answers;
  /** Personal data: kept only until /success, never logged, never put in a URL. */
  email: string;
  /** Opt-in only: false until the user ticks the box. */
  marketingConsent: boolean;
  /** Browser-generated UUID, created once; becomes Stripe's `client_reference_id`. */
  funnelUserId: string;
  /** `documentId` of the chosen plan; null = fall back to the highlighted plan. */
  selectedPlanId: string | null;
  /** Percent won on /gift; null = box not opened yet. Picked once, never re-rolled. */
  giftTier: GiftTier | null;
};

type QuizActions = {
  answer: (slug: string, values: string[]) => void;
  setEmail: (email: string) => void;
  setMarketingConsent: (consent: boolean) => void;
  next: (totalSteps?: number) => void;
  back: () => void;
  goTo: (step: number) => void;
  /** Clears the quiz (answers, email, consent, plan, gift, step). The funnel user id stays: it identifies the browser. */
  reset: () => void;
  selectPlan: (planId: string) => void;
  /** First pick wins: a stored tier is never replaced (no re-roll by reopening /gift). */
  setGiftTier: (tier: GiftTier) => void;
};

export type QuizState = QuizData & QuizActions;

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** UUID v4; `crypto.randomUUID` needs a secure context, so fall back to getRandomValues. */
export function newFunnelUserId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const emptyQuiz = (): Omit<QuizData, 'funnelUserId'> => ({
  step: 0,
  answers: {},
  email: '',
  marketingConsent: false,
  selectedPlanId: null,
  giftTier: null,
});

export const QUIZ_STORAGE_KEY = 'monkey-academy-quiz';
export const QUIZ_STORE_VERSION = 3;

/** v1 keyed answers by question `order` ("1".."4"); v2 keys them by slug. */
const V1_ORDER_TO_SLUG: Record<string, string> = { '1': 'species', '2': 'age', '3': 'problems', '4': 'goals' };

/** Steps run in sequence, so a v1 entry goes v1 → v2 → v3. */
export function migrateQuizState(persisted: unknown, version: number): Partial<QuizData> {
  let state = (persisted ?? {}) as Partial<QuizData>;
  if (version < 2) {
    const answers: Answers = {};
    for (const [key, values] of Object.entries(state.answers ?? {})) {
      const slug = V1_ORDER_TO_SLUG[key];
      if (slug && Array.isArray(values)) answers[slug] = values;
    }
    state = {
      ...emptyQuiz(),
      answers,
      selectedPlanId: state.selectedPlanId ?? null,
      funnelUserId: newFunnelUserId(),
    };
  }
  if (version < 3) {
    // v3 adds the gift; nobody has opened a box yet.
    state = { ...state, giftTier: null };
  }
  return state;
}

export const useQuiz = create<QuizState>()(
  persist(
    (set) => ({
      ...emptyQuiz(),
      funnelUserId: newFunnelUserId(),
      answer: (slug, values) => set((s) => ({ answers: { ...s.answers, [slug]: [...values] } })),
      setEmail: (email) => set({ email }),
      setMarketingConsent: (marketingConsent) => set({ marketingConsent }),
      next: (totalSteps) =>
        set((s) => ({
          step: totalSteps === undefined ? s.step + 1 : Math.min(s.step + 1, Math.max(totalSteps - 1, 0)),
        })),
      back: () => set((s) => ({ step: Math.max(s.step - 1, 0) })),
      goTo: (step) => set({ step: Math.max(0, Math.floor(step)) }),
      reset: () => set(emptyQuiz()),
      selectPlan: (planId) => set({ selectedPlanId: planId }),
      setGiftTier: (tier) => set((s) => (s.giftTier === null && isGiftTier(tier) ? { giftTier: tier } : {})),
    }),
    {
      name: QUIZ_STORAGE_KEY,
      version: QUIZ_STORE_VERSION,
      storage: createJSONStorage(() => localStorage),
      migrate: migrateQuizState,
      partialize: ({ step, answers, email, marketingConsent, funnelUserId, selectedPlanId, giftTier }): QuizData => ({
        step,
        answers,
        email,
        marketingConsent,
        funnelUserId,
        selectedPlanId,
        giftTier,
      }),
      // A hand-edited or corrupted entry must not leave us without a valid id.
      merge: (persisted, current) => {
        const merged = { ...current, ...(persisted as Partial<QuizData>) };
        if (typeof merged.funnelUserId !== 'string' || !UUID_SHAPE.test(merged.funnelUserId)) {
          merged.funnelUserId = current.funnelUserId;
        }
        if (merged.giftTier !== null && !isGiftTier(merged.giftTier)) merged.giftTier = null;
        return merged;
      },
    },
  ),
);

/** Selector helpers — components subscribe to slices, never the whole store. */
export const selectStep = (s: QuizState) => s.step;
export const selectAnswers = (s: QuizState) => s.answers;
export const selectEmail = (s: QuizState) => s.email;
export const selectMarketingConsent = (s: QuizState) => s.marketingConsent;
export const selectFunnelUserId = (s: QuizState) => s.funnelUserId;
export const selectSelectedPlanId = (s: QuizState) => s.selectedPlanId;
export const selectGiftTier = (s: QuizState) => s.giftTier;

export const selectAnswer = (s: QuizState) => s.answer;
export const selectSetEmail = (s: QuizState) => s.setEmail;
export const selectSetMarketingConsent = (s: QuizState) => s.setMarketingConsent;
export const selectNext = (s: QuizState) => s.next;
export const selectBack = (s: QuizState) => s.back;
export const selectGoTo = (s: QuizState) => s.goTo;
export const selectReset = (s: QuizState) => s.reset;
export const selectSelectPlan = (s: QuizState) => s.selectPlan;
export const selectSetGiftTier = (s: QuizState) => s.setGiftTier;
