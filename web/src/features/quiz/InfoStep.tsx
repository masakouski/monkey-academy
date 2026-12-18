import type { Ref } from 'react';
import type { InfoStep as InfoStepContent } from '../../shared/api/types';
import { MoodChart } from './MoodChart';
import styles from './InfoStep.module.css';

type Props = {
  step: InfoStepContent;
  /** Title with `{name}` already filled in. */
  title: string;
  headingRef?: Ref<HTMLHeadingElement>;
};

/** A "value" screen between questions: big stat, illustrative chart, short body. No answer. */
export function InfoStep({ step, title, headingRef }: Props) {
  const chartLabel =
    `Illustrative chart over 8 weeks: the "${step.withPlanLabel}" line climbs steadily, ` +
    `while the "${step.baselineLabel}" line stays flat. ${step.footnote}`;

  return (
    <section className={styles.wrap}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        {title}
      </h1>
      <p className={styles.stat}>
        <span className={styles.statValue}>{step.statValue}</span>
        <span className={styles.statLabel}>{step.statLabel}</span>
      </p>
      <MoodChart
        baselineLabel={step.baselineLabel}
        withPlanLabel={step.withPlanLabel}
        footnote={step.footnote}
        ariaLabel={chartLabel}
      />
      <p className={styles.body}>{step.body}</p>
    </section>
  );
}
