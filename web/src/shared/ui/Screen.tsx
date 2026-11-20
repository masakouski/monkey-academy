import type { ReactNode } from 'react';
import styles from './Screen.module.css';

type Props = {
  children: ReactNode;
  /** Sticky bottom area for the primary action (thumb zone on mobile). */
  footer?: ReactNode;
  /** Slot above the content, e.g. back button + progress. */
  header?: ReactNode;
};

export function Screen({ children, footer, header }: Props) {
  return (
    <div className={styles.page}>
      <div className={styles.column}>
        <div className={styles.topBar}>
          <span className={styles.brand} aria-label="Monkey Academy">
            <span aria-hidden="true">🐒</span> Monkey Academy
          </span>
        </div>
        {header && <div className={styles.header}>{header}</div>}
        <main className={styles.main}>{children}</main>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>
  );
}
