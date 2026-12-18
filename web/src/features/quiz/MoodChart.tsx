import styles from './MoodChart.module.css';

type Props = {
  baselineLabel: string;
  withPlanLabel: string;
  /** Spoken summary for screen readers (the drawing itself is decorative). */
  ariaLabel: string;
  footnote: string;
};

/**
 * Illustrative mood curves over 8 weeks, drawn in code: the shape is fixed here, only texts come from the CMS.
 * Lines draw in with stroke-dashoffset, then faces and labels fade in; reduced motion shows the final frame.
 */
const WEEKS = 8;
const X0 = 24;
const X1 = 288;
const Y_BOTTOM = 160;
const Y_SCALE = 1.4; // value 0..100 → px

const BASELINE = [52, 47, 54, 49, 53, 46, 51, 50];
const WITH_PLAN = [52, 56, 61, 66, 72, 78, 84, 90];

type Point = [number, number];

const toPoints = (values: number[]): Point[] =>
  values.map((v, i) => [X0 + (i * (X1 - X0)) / (WEEKS - 1), Y_BOTTOM - v * Y_SCALE]);

/** Catmull-Rom spline through the points, as cubic Bézier segments. */
function smoothPath(points: Point[]): string {
  const f = (n: number) => Number(n.toFixed(1));
  let d = `M${f(points[0][0])} ${f(points[0][1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

const baselinePts = toPoints(BASELINE);
const planPts = toPoints(WITH_PLAN);
const baselineEnd = baselinePts[baselinePts.length - 1];
const planEnd = planPts[planPts.length - 1];

function Face({ at, mood }: { at: Point; mood: 'neutral' | 'happy' }) {
  const cls = mood === 'happy' ? styles.faceHappy : styles.faceNeutral;
  return (
    <g className={`${styles.face} ${cls}`} transform={`translate(${at[0]} ${at[1]})`}>
      <circle className={styles.ear} cx={-11} cy={-3} r={4.5} />
      <circle className={styles.ear} cx={11} cy={-3} r={4.5} />
      <circle className={styles.head} r={11} />
      <circle className={styles.eye} cx={-3.8} cy={-2.5} r={1.5} />
      <circle className={styles.eye} cx={3.8} cy={-2.5} r={1.5} />
      {mood === 'happy' ? (
        <path className={styles.mouth} d="M-4.5 2.5 Q0 8 4.5 2.5" />
      ) : (
        <path className={styles.mouth} d="M-4 4.5 H4" />
      )}
    </g>
  );
}

export function MoodChart({ baselineLabel, withPlanLabel, ariaLabel, footnote }: Props) {
  return (
    <figure className={styles.figure} role="img" aria-label={ariaLabel}>
      <svg className={styles.svg} viewBox="0 0 320 190" focusable="false" aria-hidden="true">
        <line className={styles.grid} x1={X0} x2={X1} y1={Y_BOTTOM - 50 * Y_SCALE} y2={Y_BOTTOM - 50 * Y_SCALE} />
        <line className={styles.axis} x1={X0} x2={X1} y1={Y_BOTTOM + 6} y2={Y_BOTTOM + 6} />
        <text className={styles.tick} x={X0} y={Y_BOTTOM + 24} textAnchor="start">
          Week 1
        </text>
        <text className={styles.tick} x={X1} y={Y_BOTTOM + 24} textAnchor="end">
          Week {WEEKS}
        </text>
        <path className={`${styles.line} ${styles.baseline}`} d={smoothPath(baselinePts)} pathLength={1} />
        <path className={`${styles.line} ${styles.plan}`} d={smoothPath(planPts)} pathLength={1} />
        <Face at={baselineEnd} mood="neutral" />
        <Face at={planEnd} mood="happy" />
      </svg>
      {(withPlanLabel || baselineLabel) && (
        <ul className={styles.legend}>
          {withPlanLabel && (
            <li>
              <span className={`${styles.swatch} ${styles.swatchPlan}`} />
              {withPlanLabel}
            </li>
          )}
          {baselineLabel && (
            <li>
              <span className={`${styles.swatch} ${styles.swatchBaseline}`} />
              {baselineLabel}
            </li>
          )}
        </ul>
      )}
      <figcaption className={styles.footnote}>{footnote}</figcaption>
    </figure>
  );
}
