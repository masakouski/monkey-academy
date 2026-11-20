import styles from './ProgressBar.module.css';

type Props = { current: number; total: number; label?: string };

/** `current` is 1-based. */
export function ProgressBar({ current, total, label = 'Quiz progress' }: Props) {
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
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
        <div className={styles.fill} style={{ width: `${pct}%` }} />
      </div>
      <span className={styles.count} aria-hidden="true">
        {current}/{total}
      </span>
    </div>
  );
}
