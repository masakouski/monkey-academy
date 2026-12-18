import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboarding } from '../../shared/api/useOnboarding';
import { Button } from '../../shared/ui/Button';
import { Screen } from '../../shared/ui/Screen';
import { StatusMessage } from '../../shared/ui/StatusMessage';
import { selectGiftTier, selectSetGiftTier, useQuiz } from '../quiz/store';
import { useCompleteQuiz } from '../quiz/useCompleteQuiz';
import { Confetti, GiftBox } from './GiftBox';
import { fillPercent, pickGiftTier } from './giftTier';
import styles from './GiftPage.module.css';

/** Used when the content was pulled before the gift copy existed. */
const FALLBACK = {
  giftTitle: 'A little gift before your plan',
  giftSubtitle: '',
  giftTapLabel: 'Tap to open',
  giftResultTitle: 'You unlocked {percent} off your first payment',
  giftResultText: '',
  giftCtaLabel: 'Claim my discount',
};

type Props = {
  /** Injectable for tests; the tier is rolled once and persisted. */
  random?: () => number;
};

/**
 * Between /loading and /paywall: a wobbling gift box (a real button). Opening it rolls the discount tier
 * once (persisted as `giftTier`); coming back shows the opened box with the same tier, never a re-roll.
 */
export function GiftPage({ random = Math.random }: Props) {
  const onboarding = useOnboarding();
  const ready = useCompleteQuiz(onboarding.data);
  const giftTier = useQuiz(selectGiftTier);
  const setGiftTier = useQuiz(selectSetGiftTier);
  const navigate = useNavigate();

  const [justOpened, setJustOpened] = useState(false);
  const [openedByKeyboard, setOpenedByKeyboard] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const ctaRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (ready) titleRef.current?.focus();
  }, [ready]);

  // The box button disappears when it opens. Keyboard users get focus handed to the next action so it isn't
  // dropped; a tap doesn't move focus (that would draw a focus ring on the CTA). The result is announced by
  // the aria-live region either way.
  useEffect(() => {
    if (justOpened && openedByKeyboard) ctaRef.current?.focus();
  }, [justOpened, openedByKeyboard]);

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
  if (!ready) return null; // the guard redirects right after this render

  const copy = { ...FALLBACK, ...stripEmpty(onboarding.data.copy) };
  const opened = giftTier !== null;

  const open = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (giftTier === null) setGiftTier(pickGiftTier(random));
    // detail === 0: the click was synthesised from Enter/Space, not a pointer.
    setOpenedByKeyboard(event.detail === 0);
    setJustOpened(true);
  };

  return (
    <Screen
      footer={
        opened && (
          <div className={styles.footer} data-animate={justOpened || undefined}>
            <Button ref={ctaRef} onClick={() => navigate('/paywall')}>
              {copy.giftCtaLabel}
            </Button>
          </div>
        )
      }
    >
      <div className={styles.wrap}>
        <header className={styles.intro}>
          <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
            {copy.giftTitle}
          </h1>
          {copy.giftSubtitle && <p className={styles.subtitle}>{copy.giftSubtitle}</p>}
        </header>

        {opened ? (
          <div className={styles.stage}>
            <GiftBox state={justOpened ? 'opening' : 'open'} />
            {justOpened && <Confetti />}
          </div>
        ) : (
          <button type="button" className={styles.boxButton} onClick={open}>
            <GiftBox state="closed" />
            <span className={styles.tapLabel}>{copy.giftTapLabel}</span>
          </button>
        )}

        {/* Always in the DOM so the result is announced when it appears. */}
        <div className={styles.result} aria-live="polite" data-animate={justOpened || undefined}>
          {opened && (
            <>
              <h2 className={styles.resultTitle}>{fillPercent(copy.giftResultTitle, giftTier)}</h2>
              {copy.giftResultText && <p className={styles.resultText}>{copy.giftResultText}</p>}
            </>
          )}
        </div>
      </div>
    </Screen>
  );
}

/** Drops empty CMS strings so the fallbacks above apply to them too. */
function stripEmpty<T extends object>(copy: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(copy).filter(([, v]) => typeof v === 'string' && v.trim() !== ''),
  ) as Partial<T>;
}
