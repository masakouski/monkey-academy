import { lazy, Suspense, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboarding } from '../../shared/api/useOnboarding';
import { Screen } from '../../shared/ui/Screen';
import { MonkeyFallback } from './MonkeyFallback';
import styles from './LoadingPage.module.css';

const MonkeyAnimation = lazy(() => import('./MonkeyAnimation'));

export const LOADING_DURATION_MS = 3000;
const FALLBACK_TITLE = 'Building a plan for your monkey…';

export function LoadingPage() {
  const navigate = useNavigate();
  const onboarding = useOnboarding();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const title = onboarding.data?.copy.loadingTitle ?? FALLBACK_TITLE;

  useEffect(() => {
    titleRef.current?.focus();
    const t = window.setTimeout(() => navigate('/paywall', { replace: true }), LOADING_DURATION_MS);
    return () => window.clearTimeout(t);
  }, [navigate]);

  return (
    <Screen>
      <div className={styles.wrap}>
        <Suspense fallback={<MonkeyFallback />}>
          <MonkeyAnimation />
        </Suspense>
        <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
          {title}
        </h1>
        <div
          className={styles.bar}
          role="progressbar"
          aria-label="Plan progress"
          aria-valuetext="Working on it"
          style={{ animationDuration: `${LOADING_DURATION_MS}ms` }}
        />
        <ul className={styles.steps}>
          <li>Matching lessons to your monkey's age</li>
          <li>Prioritising your goals</li>
          <li>Packing the banana budget</li>
        </ul>
      </div>
    </Screen>
  );
}
