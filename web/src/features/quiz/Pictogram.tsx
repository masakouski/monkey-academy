import type { CSSProperties } from 'react';
import { clampFilled, PICTOGRAM_TOTAL } from './infoVisual';
import styles from './Pictogram.module.css';

type Props = {
  filled: number;
  /** Spoken summary, e.g. "7 of 10 monkey owners deal with the same chaos. Illustrative data…". */
  ariaLabel: string;
  footnote: string;
};

/** Simple original monkey head: ears, head, lighter face, two eyes. Centred on 0,0. */
function Head() {
  return (
    <>
      <circle className={styles.ear} cx={-13} cy={-2} r={6} />
      <circle className={styles.ear} cx={13} cy={-2} r={6} />
      <circle className={styles.head} r={13} />
      <ellipse className={styles.face} cx={0} cy={3} rx={9} ry={8} />
      <circle className={styles.eye} cx={-3.6} cy={0.5} r={1.6} />
      <circle className={styles.eye} cx={3.6} cy={0.5} r={1.6} />
      <path className={styles.mouth} d="M-3 6 Q0 8.5 3 6" />
    </>
  );
}

/**
 * "7 in 10" as 10 heads in two rows of five, the first `filled` in fur brown, the rest muted.
 * Heads pop in one by one (CSS, staggered by index); reduced motion shows them all at once.
 */
export function Pictogram({ filled, ariaLabel, footnote }: Props) {
  const n = clampFilled(filled);
  return (
    <figure className={styles.figure} role="img" aria-label={ariaLabel}>
      <svg className={styles.svg} viewBox="0 0 200 84" focusable="false" aria-hidden="true">
        {Array.from({ length: PICTOGRAM_TOTAL }, (_, i) => {
          const x = 20 + (i % 5) * 40;
          const y = 20 + Math.floor(i / 5) * 44;
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <g
                className={styles.slot}
                data-filled={i < n || undefined}
                data-testid="pictogram-head"
                style={{ '--i': i } as CSSProperties}
              >
                <Head />
              </g>
            </g>
          );
        })}
      </svg>
      <figcaption className={styles.footnote}>{footnote}</figcaption>
    </figure>
  );
}
