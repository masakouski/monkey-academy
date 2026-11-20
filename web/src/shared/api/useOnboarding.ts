import { useCallback, useEffect, useState } from 'react';
import { getCachedOnboarding, loadOnboarding } from './onboarding';
import type { OnboardingResponse } from './types';

export type OnboardingState =
  | { status: 'loading'; data: null; error: null }
  | { status: 'error'; data: null; error: string }
  | { status: 'success'; data: OnboardingResponse; error: null };

function initialState(): OnboardingState {
  const cached = getCachedOnboarding();
  return cached
    ? { status: 'success', data: cached, error: null }
    : { status: 'loading', data: null, error: null };
}

export function useOnboarding(): OnboardingState & { retry: () => void } {
  const [state, setState] = useState<OnboardingState>(initialState);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadOnboarding().then(
      (data) => {
        if (active) setState({ status: 'success', data, error: null });
      },
      (err: unknown) => {
        if (!active) return;
        const message = err instanceof Error ? err.message : 'Something went wrong.';
        setState({ status: 'error', data: null, error: message });
      },
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading', data: null, error: null });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}
