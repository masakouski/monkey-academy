import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboarding } from '../../shared/api/useOnboarding';
import { Button } from '../../shared/ui/Button';
import { Screen } from '../../shared/ui/Screen';
import { selectReset, useQuiz } from '../quiz/store';
import { toParagraphs } from './paragraphs';
import { StoreBadge } from './StoreBadge';
import styles from './DemoEndPage.module.css';

const FALLBACK = {
  demoEndTitle: 'Thanks for trying the demo!',
  demoEndText: 'Monkey Academy is a demo of a possible onboarding funnel, not a real app.',
};

/** "Download the app" lands here: the end of the demo, with placeholder store badges and a restart. */
export function DemoEndPage() {
  const onboarding = useOnboarding();
  const reset = useQuiz(selectReset);
  const navigate = useNavigate();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const copy = onboarding.data?.copy;
  const title = copy?.demoEndTitle || FALLBACK.demoEndTitle;
  const text = copy?.demoEndText || FALLBACK.demoEndText;

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const startOver = () => {
    reset();
    navigate('/');
  };

  return (
    <Screen
      footer={
        <Button onClick={startOver} variant="primary">
          Start over
        </Button>
      }
    >
      <div className={styles.wrap}>
        <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
          {title}
        </h1>
        <div className={styles.text}>
          {toParagraphs(text).map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
        <ul className={styles.badges} aria-label="App stores (placeholders)">
          <li>
            <StoreBadge platform="ios" />
          </li>
          <li>
            <StoreBadge platform="android" />
          </li>
        </ul>
      </div>
    </Screen>
  );
}
