import styles from './ProgressBar.module.css';

type Props = { current: number; total: number; label?: string };

const pct = (part: number, total: number) => `${total > 0 ? (Math.max(0, Math.min(part, total)) / total) * 100 : 0}%`;

/**
 * Segmented by step: completed steps are solid, the current step's share is semi-transparent
 * until the user presses Next. `current` is 1-based.
 */
export function ProgressBar({ current, total, label = 'Quiz progress' }: Props) {
  return (
    <div className={styles.wrap}>
      <div
        className={styles.track}
        role="progressbar"
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={current}
        aria-valuetext={`Step ${current} of ${total}`}
      >
        <div className={styles.current} data-part="current" style={{ width: pct(current, total) }} />
        <div className={styles.done} data-part="done" style={{ width: pct(current - 1, total) }} />
      </div>
      <span className={styles.count} aria-hidden="true">
        {current}/{total}
      </span>
    </div>
  );
}
