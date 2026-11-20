import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Answers = Record<string, string[]>;

type QuizData = {
  /** Zero-based index into the sorted question list. */
  step: number;
  /** Key = question `order` as string ("1".."4"), value = selected option values (contract shape). */
  answers: Answers;
  /** `documentId` of the chosen plan; null = fall back to the highlighted plan. */
  selectedPlanId: string | null;
};

type QuizActions = {
  answer: (questionOrder: number | string, values: string[]) => void;
  next: (totalSteps?: number) => void;
  back: () => void;
  reset: () => void;
  selectPlan: (planId: string) => void;
};

export type QuizState = QuizData & QuizActions;

const initialData: QuizData = { step: 0, answers: {}, selectedPlanId: null };

export const QUIZ_STORAGE_KEY = 'monkey-academy-quiz';

export const useQuiz = create<QuizState>()(
  persist(
    (set) => ({
      ...initialData,
      answer: (questionOrder, values) =>
        set((s) => ({ answers: { ...s.answers, [String(questionOrder)]: [...values] } })),
      next: (totalSteps) =>
        set((s) => ({
          step: totalSteps === undefined ? s.step + 1 : Math.min(s.step + 1, Math.max(totalSteps - 1, 0)),
        })),
      back: () => set((s) => ({ step: Math.max(s.step - 1, 0) })),
      reset: () => set({ ...initialData, answers: {} }),
      selectPlan: (planId) => set({ selectedPlanId: planId }),
    }),
    {
      name: QUIZ_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ step, answers, selectedPlanId }): QuizData => ({ step, answers, selectedPlanId }),
    },
  ),
);

/** Selector helpers — components subscribe to slices, never the whole store. */
export const selectStep = (s: QuizState) => s.step;
export const selectAnswers = (s: QuizState) => s.answers;
export const selectSelectedPlanId = (s: QuizState) => s.selectedPlanId;
