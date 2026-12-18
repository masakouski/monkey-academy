import { useEffect, useState } from 'react';
import { CHECKLIST_ITEMS, checklistDoneAt } from './checklist';
import styles from './LoadingChecklist.module.css';

type Props = { durationMs: number; items?: string[] };

/**
 * Decorative progress: each item spins (small CSS circle), then turns into a check, one after another.
 * Not a live region — the page title and the progress bar already tell screen readers what is happening,
 * and three announcements in four seconds would only be noise. With reduced motion the circle doesn't spin;
 * checks still appear in sequence (timers, not animation).
 */
export function LoadingChecklist({ durationMs, items = CHECKLIST_ITEMS }: Props) {
  const [done, setDone] = useState(0);

  useEffect(() => {
    const timers = items.map((_, i) =>
      window.setTimeout(() => setDone((d) => Math.max(d, i + 1)), checklistDoneAt(i, items.length, durationMs)),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [items, durationMs]);

  return (
    <ul className={styles.list}>
      {items.map((text, i) => {
        const state = i < done ? 'done' : i === done ? 'active' : 'pending';
        return (
          <li key={text} className={styles.item} data-state={state}>
            <span className={styles.icon} aria-hidden="true">
              {state === 'done' ? (
                <svg viewBox="0 0 20 20" focusable="false" className={styles.check}>
                  <circle cx={10} cy={10} r={10} className={styles.checkBg} />
                  <path d="M5.5 10.5 8.5 13.5 14.5 7" className={styles.checkMark} />
                </svg>
              ) : (
                <span className={styles.spinner} />
              )}
            </span>
            <span className={styles.text}>{text}</span>
          </li>
        );
      })}
    </ul>
  );
}
