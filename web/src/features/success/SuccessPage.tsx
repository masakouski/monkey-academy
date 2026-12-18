import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useOnboarding } from '../../shared/api/useOnboarding';
import { Screen } from '../../shared/ui/Screen';
import { selectReset, useQuiz } from '../quiz/store';
import styles from './SuccessPage.module.css';

const FALLBACK = {
  successTitle: 'Welcome to Monkey Academy!',
  successText: 'Thanks for subscribing. Your first lesson is on its way.',
};

/**
 * Display-only. Payment truth lives in the Stripe webhook, never in this redirect.
 */
export function SuccessPage() {
  const reset = useQuiz(selectReset);
  const onboarding = useOnboarding();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const copy = onboarding.data?.copy ?? FALLBACK;

  useEffect(() => {
    reset();
    titleRef.current?.focus();
  }, [reset]);

  return (
    <Screen>
      <div className={styles.wrap}>
        <div className={styles.badge} aria-hidden="true">
          🎓
        </div>
        <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
          {copy.successTitle}
        </h1>
        <p className={styles.text}>{copy.successText}</p>
        <Link to="/" className={styles.link}>
          Back to start
        </Link>
      </div>
    </Screen>
  );
}
