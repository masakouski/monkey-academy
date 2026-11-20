import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboarding } from '../../shared/api/useOnboarding';
import { Button } from '../../shared/ui/Button';
import { ProgressBar } from '../../shared/ui/ProgressBar';
import { Screen } from '../../shared/ui/Screen';
import { StatusMessage } from '../../shared/ui/StatusMessage';
import { QuestionStep } from './QuestionStep';
import { selectAnswers, selectStep, useQuiz } from './store';
import styles from './QuizPage.module.css';

const EMPTY: string[] = [];

export function QuizPage() {
  const onboarding = useOnboarding();
  const navigate = useNavigate();

  const step = useQuiz(selectStep);
  const answers = useQuiz(selectAnswers);
  const answer = useQuiz((s) => s.answer);
  const next = useQuiz((s) => s.next);
  const back = useQuiz((s) => s.back);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const prevStep = useRef(step);

  // Move focus to the new question's heading on step change (not on first render).
  useEffect(() => {
    if (prevStep.current !== step) {
      prevStep.current = step;
      headingRef.current?.focus();
    }
  }, [step]);

  if (onboarding.status === 'loading') {
    return (
      <Screen>
        <StatusMessage kind="loading" message="Fetching the questions…" />
      </Screen>
    );
  }
  if (onboarding.status === 'error') {
    return (
      <Screen>
        <StatusMessage kind="error" message={onboarding.error} onRetry={onboarding.retry} />
      </Screen>
    );
  }

  const { questions, copy } = onboarding.data;
  if (questions.length === 0) {
    return (
      <Screen>
        <StatusMessage kind="error" message="No questions are published yet." />
      </Screen>
    );
  }

  // Persisted step may be stale if the CMS removed questions — clamp it.
  const index = Math.min(step, questions.length - 1);
  const question = questions[index];
  const selected = answers[String(question.order)] ?? EMPTY;
  const isLast = index === questions.length - 1;

  const handleNext = () => {
    if (isLast) navigate('/loading');
    else next(questions.length);
  };

  return (
    <Screen
      header={
        <div className={styles.nav}>
          <Button
            variant="ghost"
            onClick={back}
            disabled={index === 0}
            className={index === 0 ? styles.hiddenBack : undefined}
            aria-hidden={index === 0 || undefined}
            tabIndex={index === 0 ? -1 : undefined}
          >
            ← Back
          </Button>
          <ProgressBar current={index + 1} total={questions.length} />
        </div>
      }
      footer={
        <Button onClick={handleNext} disabled={selected.length === 0}>
          {isLast ? 'See my plan' : 'Next'}
        </Button>
      }
    >
      <p className={styles.eyebrow}>{copy.quizTitle}</p>
      <QuestionStep
        key={question.documentId}
        question={question}
        selected={selected}
        onChange={(values) => answer(question.order, values)}
        headingRef={headingRef}
      />
    </Screen>
  );
}
