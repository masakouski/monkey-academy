import { useEffect, useRef, useState } from 'react';
import { CheckoutError, startCheckout } from '../../shared/api/checkout';
import { useOnboarding } from '../../shared/api/useOnboarding';
import { Button } from '../../shared/ui/Button';
import { Screen } from '../../shared/ui/Screen';
import { StatusMessage } from '../../shared/ui/StatusMessage';
import { fillPercent } from '../gift/giftTier';
import {
  selectAnswers,
  selectEmail,
  selectFunnelUserId,
  selectGiftTier,
  selectMarketingConsent,
  selectSelectedPlanId,
  selectSelectPlan,
  useQuiz,
} from '../quiz/store';
import { useCompleteQuiz } from '../quiz/useCompleteQuiz';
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
  const giftTier = useQuiz(selectGiftTier);

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const ready = useCompleteQuiz(onboarding.data);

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
        ...(giftTier !== null && { giftTier }),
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
        {giftTier !== null && (
          <p className={styles.gift}>
            <span aria-hidden="true">🎁</span> {fillPercent('−{percent} gift applied', giftTier)}
          </p>
        )}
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
              giftTier={giftTier}
            />
          ))}
        </fieldset>
      )}
      <p className={styles.fineprint}>Test mode — no real money moves. Cancel anytime.</p>
    </Screen>
  );
}
