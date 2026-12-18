import type { Ref } from 'react';
import type { InfoStep as InfoStepContent } from '../../shared/api/types';
import { MoodChart } from './MoodChart';
import { chartLabel, clampFilled, pictogramLabel } from './infoVisual';
import { Pictogram } from './Pictogram';
import styles from './InfoStep.module.css';

type Props = {
  step: InfoStepContent;
  /** Title with `{name}` already filled in. */
  title: string;
  headingRef?: Ref<HTMLHeadingElement>;
};

/** A "value" screen between questions: big stat, illustrative visual, short body. No answer. */
export function InfoStep({ step, title, headingRef }: Props) {
  return (
    <section className={styles.wrap}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        {title}
      </h1>
      <p className={styles.stat}>
        <span className={styles.statValue}>{step.statValue}</span>
        <span className={styles.statLabel}>{step.statLabel}</span>
      </p>
      {step.visual === 'pictogram' ? (
        <Pictogram filled={clampFilled(step.pictogramFilled)} footnote={step.footnote} ariaLabel={pictogramLabel(step)} />
      ) : (
        // 'moodChart', and the fallback for content pulled before `visual` existed
        <MoodChart
          baselineLabel={step.baselineLabel}
          withPlanLabel={step.withPlanLabel}
          footnote={step.footnote}
          ariaLabel={chartLabel(step)}
        />
      )}
      <p className={styles.body}>{step.body}</p>
    </section>
  );
}
