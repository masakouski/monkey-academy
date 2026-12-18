import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboarding } from '../../shared/api/useOnboarding';
import { Screen } from '../../shared/ui/Screen';
import { LoadingChecklist } from './LoadingChecklist';
import { hasLottieAsset } from './lottieAsset';
import { SWING_CYCLE_MS, SwingingMonkey } from './SwingingMonkey';
import styles from './LoadingPage.module.css';

const MonkeyAnimation = lazy(() => import('./MonkeyAnimation'));

/** One full vine-to-vine loop of the swinging monkey. */
export const LOADING_DURATION_MS = SWING_CYCLE_MS;
const FALLBACK_TITLE = 'Building a plan for your monkey…';

export function LoadingPage() {
  const navigate = useNavigate();
  const onboarding = useOnboarding();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const title = onboarding.data?.copy.loadingTitle ?? FALLBACK_TITLE;
  const [useLottie, setUseLottie] = useState(false);

  // The SVG scene is the default; the Lottie chunk is only fetched when /monkey.lottie exists.
  useEffect(() => {
    let active = true;
    hasLottieAsset().then((exists) => {
      if (active) setUseLottie(exists);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    titleRef.current?.focus();
    const t = window.setTimeout(() => navigate('/gift', { replace: true }), LOADING_DURATION_MS);
    return () => window.clearTimeout(t);
  }, [navigate]);

  return (
    <Screen>
      <div className={styles.wrap}>
        {useLottie ? (
          <Suspense fallback={<SwingingMonkey />}>
            <MonkeyAnimation />
          </Suspense>
        ) : (
          <SwingingMonkey />
        )}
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
        <LoadingChecklist durationMs={LOADING_DURATION_MS} />
      </div>
    </Screen>
  );
}
