import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { OnboardingResponse } from '../../shared/api/types';
import { firstIncompleteStep } from './steps';
import { selectAnswers, selectEmail, selectGoTo, useQuiz } from './store';

/**
 * Guard for the pages after the quiz (/gift, /paywall): when a step still needs input, jump to exactly
 * that step and go back to the quiz. Returns true once the quiz is complete; false while content loads
 * or while the redirect is on its way (render nothing then).
 */
export function useCompleteQuiz(data: OnboardingResponse | null): boolean {
  const answers = useQuiz(selectAnswers);
  const email = useQuiz(selectEmail);
  const goTo = useQuiz(selectGoTo);
  const navigate = useNavigate();

  // Index of the first unfinished step (-1 = complete); null while content loads.
  const incomplete = data ? firstIncompleteStep(data.steps, answers, email) : null;

  useEffect(() => {
    if (incomplete === null || incomplete === -1) return;
    goTo(incomplete);
    navigate('/', { replace: true });
  }, [incomplete, goTo, navigate]);

  return incomplete === -1;
}
