import styles from './GiftBox.module.css';

type Props = {
  /** closed: wobbling box; opening: lid flies off, the coupon rises (first open); open: final state (revisit). */
  state: 'closed' | 'opening' | 'open';
  /** Text on the coupon that comes out of the box ("−15%"); only drawn once the box is open. */
  coupon?: string;
};

/**
 * Original gift box drawn in code: green box, banana-yellow ribbon and bow. Decorative (aria-hidden): the
 * page announces the result in text. The coupon is drawn before the box front, so it starts hidden inside
 * the box and rises out of it.
 */
export function GiftBox({ state, coupon }: Props) {
  return (
    <svg
      className={styles.box}
      data-state={state}
      viewBox="0 0 160 150"
      aria-hidden="true"
      focusable="false"
      data-testid="gift-box"
    >
      <ellipse className={styles.shadow} cx={80} cy={142} rx={58} ry={6} />
      {state !== 'closed' && <circle className={styles.glow} cx={80} cy={66} r={46} />}
      {state !== 'closed' && coupon && (
        <g className={styles.coupon} data-testid="gift-coupon">
          <rect className={styles.couponPaper} x={38} y={72} width={84} height={46} rx={7} />
          <rect className={styles.couponEdge} x={43} y={77} width={74} height={36} rx={4} />
          <text className={styles.couponText} x={80} y={96} textAnchor="middle" dominantBaseline="central">
            {coupon}
          </text>
        </g>
      )}
      <g className={styles.body}>
        <rect className={styles.paper} x={26} y={66} width={108} height={72} rx={6} />
        <rect className={styles.ribbon} x={72} y={66} width={16} height={72} />
        <rect className={styles.paperShade} x={26} y={66} width={108} height={8} />
      </g>
      <g className={styles.lid}>
        <rect className={styles.paperDark} x={18} y={46} width={124} height={24} rx={5} />
        <rect className={styles.ribbon} x={72} y={46} width={16} height={24} />
        <path className={styles.bow} d="M80 44 C 62 20, 44 30, 54 42 C 60 48, 72 46, 80 44 Z" />
        <path className={styles.bow} d="M80 44 C 98 20, 116 30, 106 42 C 100 48, 88 46, 80 44 Z" />
        <circle className={styles.knot} cx={80} cy={43} r={6} />
      </g>
    </svg>
  );
}

/** A few confetti bits flying out of the box; each one's direction is set in the CSS module. */
export function Confetti() {
  return (
    <span className={styles.confetti} aria-hidden="true" data-testid="confetti">
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} className={styles.bit} />
      ))}
    </span>
  );
}
