import { Fragment, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Step } from '../../shared/api/types';
import { useOnboarding } from '../../shared/api/useOnboarding';
import { Button } from '../../shared/ui/Button';
import { ProgressBar } from '../../shared/ui/ProgressBar';
import { Screen } from '../../shared/ui/Screen';
import { StatusMessage } from '../../shared/ui/StatusMessage';
import { EmailStep } from './EmailStep';
import { InfoStep } from './InfoStep';
import { QuestionStep } from './QuestionStep';
import { interpolateName, isStepComplete, monkeyName, progressAt } from './steps';
import {
  selectAnswer,
  selectAnswers,
  selectBack,
  selectEmail,
  selectMarketingConsent,
  selectNext,
  selectSetEmail,
  selectSetMarketingConsent,
  selectStep,
  useQuiz,
} from './store';
import { TextQuestionStep } from './TextQuestionStep';
import { normalizeName } from './validation';
import styles from './QuizPage.module.css';

const EMPTY: string[] = [];

const stepKey = (step: Step) => (step.type === 'email' ? 'email' : step.documentId);

function nextLabel(step: Step, isLast: boolean) {
  if (step.type === 'email') return 'Get my plan';
  return isLast ? 'See my plan' : 'Next';
}

export function QuizPage() {
  const onboarding = useOnboarding();
  const navigate = useNavigate();

  const stepIndex = useQuiz(selectStep);
  const answers = useQuiz(selectAnswers);
  const email = useQuiz(selectEmail);
  const marketingConsent = useQuiz(selectMarketingConsent);
  const answer = useQuiz(selectAnswer);
  const setEmail = useQuiz(selectSetEmail);
  const setMarketingConsent = useQuiz(selectSetMarketingConsent);
  const next = useQuiz(selectNext);
  const back = useQuiz(selectBack);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const prevStep = useRef(stepIndex);

  // Move focus to the new step's heading on step change (not on first render).
  useEffect(() => {
    if (prevStep.current !== stepIndex) {
      prevStep.current = stepIndex;
      headingRef.current?.focus();
    }
  }, [stepIndex]);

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

  const { steps, copy } = onboarding.data;
  if (steps.length === 0) {
    return (
      <Screen>
        <StatusMessage kind="error" message="No questions are published yet." />
      </Screen>
    );
  }

  // Persisted step may be stale if the CMS removed steps — clamp it.
  const index = Math.min(stepIndex, steps.length - 1);
  const step = steps[index];
  const isLast = index === steps.length - 1;
  const complete = isStepComplete(step, answers, email);
  const progress = progressAt(steps, index);
  const title = interpolateName(step.title, monkeyName(answers));

  const handleNext = () => {
    if (!isStepComplete(step, answers, email)) return;
    // Store the trimmed name once the user commits to it (the input keeps raw text while typing).
    if (step.type === 'question' && step.kind === 'text') {
      answer(step.slug, [normalizeName(answers[step.slug]?.[0])]);
    }
    if (step.type === 'email') setEmail(email.trim());
    if (isLast) navigate('/loading');
    else next(steps.length);
  };

  let body;
  switch (step.type) {
    case 'question':
      body =
        step.kind === 'text' ? (
          <TextQuestionStep
            question={step}
            title={title}
            value={answers[step.slug]?.[0] ?? ''}
            onChange={(value) => answer(step.slug, [value])}
            onSubmit={handleNext}
            headingRef={headingRef}
          />
        ) : (
          <QuestionStep
            question={step}
            title={title}
            selected={answers[step.slug] ?? EMPTY}
            onChange={(values) => answer(step.slug, values)}
            headingRef={headingRef}
          />
        );
      break;
    case 'info':
      body = <InfoStep step={step} title={title} headingRef={headingRef} />;
      break;
    case 'email':
      body = (
        <EmailStep
          step={step}
          title={title}
          email={email}
          marketingConsent={marketingConsent}
          onEmailChange={setEmail}
          onConsentChange={setMarketingConsent}
          onSubmit={handleNext}
          headingRef={headingRef}
        />
      );
      break;
  }

  return (
    <Screen
      header={
        <div className={styles.nav} data-testid="quiz-header">
          <div className={styles.side}>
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
          </div>
          <div className={styles.center}>
            {progress && <ProgressBar current={progress.current} total={progress.total} showCount={false} />}
          </div>
          <div className={`${styles.side} ${styles.sideEnd}`}>
            {progress && (
              <span className={styles.count} aria-hidden="true">
                {progress.current}/{progress.total}
              </span>
            )}
          </div>
        </div>
      }
      footer={
        <Button onClick={handleNext} disabled={!complete}>
          {nextLabel(step, isLast)}
        </Button>
      }
    >
      {step.type === 'question' && <p className={styles.eyebrow}>{copy.quizTitle}</p>}
      <Fragment key={stepKey(step)}>{body}</Fragment>
    </Screen>
  );
}
