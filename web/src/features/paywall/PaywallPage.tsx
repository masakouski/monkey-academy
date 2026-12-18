import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckoutError, startCheckout } from '../../shared/api/checkout';
import { useOnboarding } from '../../shared/api/useOnboarding';
import { Button } from '../../shared/ui/Button';
import { Screen } from '../../shared/ui/Screen';
import { StatusMessage } from '../../shared/ui/StatusMessage';
import { firstIncompleteStep } from '../quiz/steps';
import {
  selectAnswers,
  selectEmail,
  selectFunnelUserId,
  selectGoTo,
  selectMarketingConsent,
  selectSelectedPlanId,
  selectSelectPlan,
  useQuiz,
} from '../quiz/store';
import { PlanOption } from './PlanOption';
import { resolveSelectedPlan, summarizeAnswers } from './summary';
import styles from './PaywallPage.module.css';

export function PaywallPage() {
  const onboarding = useOnboarding();
  const answers = useQuiz(selectAnswers);
  const email = useQuiz(selectEmail);
  const marketingConsent = useQuiz(selectMarketingConsent);
  const funnelUserId = useQuiz(selectFunnelUserId);
  const selectedPlanId = useQuiz(selectSelectedPlanId);
  const selectPlan = useQuiz(selectSelectPlan);
  const goTo = useQuiz(selectGoTo);
  const navigate = useNavigate();

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Index of the first unfinished step (-1 = complete); null while content loads.
  const incomplete = onboarding.data ? firstIncompleteStep(onboarding.data.steps, answers, email) : null;
  const ready = incomplete === -1;

  useEffect(() => {
    if (incomplete === null || incomplete === -1) return;
    goTo(incomplete); // send the user back to exactly the step that still needs input
    navigate('/', { replace: true });
  }, [incomplete, goTo, navigate]);

  useEffect(() => {
    if (ready) titleRef.current?.focus();
  }, [ready]);

  if (onboarding.status === 'loading') {
    return (
      <Screen>
        <StatusMessage kind="loading" />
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

  if (!ready) return null; // the redirect effect runs right after this render

  const { steps, plans, copy } = onboarding.data;
  const plan = resolveSelectedPlan(plans, selectedPlanId);
  const summary = summarizeAnswers(steps, answers);

  const handleCheckout = async () => {
    if (!plan) return;
    setPending(true);
    setError(null);
    try {
      const url = await startCheckout({
        priceId: plan.stripePriceId,
        answers,
        email,
        funnelUserId,
        marketingConsent,
      });
      window.location.assign(url); // keep `pending` — we're leaving the page
    } catch (err) {
      setError(err instanceof CheckoutError ? err.message : 'Something went wrong. Please try again.');
      setPending(false);
    }
  };

  return (
    <Screen
      footer={
        <div className={styles.footer}>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <Button onClick={handleCheckout} loading={pending} disabled={!plan}>
            {pending ? 'Opening secure checkout…' : copy.ctaLabel}
          </Button>
          <p className={styles.summary}>{summary}</p>
        </div>
      }
    >
      <header className={styles.intro}>
        <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
          {copy.paywallTitle}
        </h1>
        <p className={styles.subtitle}>{copy.paywallSubtitle}</p>
      </header>

      {plans.length === 0 ? (
        <StatusMessage kind="error" message="No plans are available right now." />
      ) : (
        <fieldset className={styles.plans}>
          <legend className="visually-hidden">Choose a plan</legend>
          {plans.map((p) => (
            <PlanOption
              key={p.documentId}
              plan={p}
              name="plan"
              checked={p.documentId === plan?.documentId}
              onSelect={selectPlan}
            />
          ))}
        </fieldset>
      )}
      <p className={styles.fineprint}>Test mode — no real money moves. Cancel anytime.</p>
    </Screen>
  );
}
