import styles from './StoreBadge.module.css';

type Props = { platform: 'ios' | 'android' };

const LABELS: Record<Props['platform'], { small: string; big: string }> = {
  ios: { small: 'Download on the', big: 'App Store' },
  android: { small: 'Get it on', big: 'Google Play' },
};

/** Generic phone glyph: no store logos, these badges are placeholders drawn in code. */
function PhoneGlyph({ platform }: Props) {
  return (
    <svg className={styles.glyph} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x={6} y={2} width={12} height={20} rx={3} className={styles.glyphBody} />
      {platform === 'ios' ? (
        <rect x={10} y={4} width={4} height={1.4} rx={0.7} className={styles.glyphDetail} />
      ) : (
        <circle cx={12} cy={4.8} r={0.9} className={styles.glyphDetail} />
      )}
      <circle cx={12} cy={12} r={3} className={styles.glyphDetail} />
    </svg>
  );
}

/** Disabled placeholder store button, clearly marked "Demo". */
export function StoreBadge({ platform }: Props) {
  const { small, big } = LABELS[platform];
  return (
    <button type="button" className={styles.badge} disabled aria-label={`${big} (demo, not available)`}>
      <PhoneGlyph platform={platform} />
      <span className={styles.text} aria-hidden="true">
        <span className={styles.small}>{small}</span>
        <span className={styles.big}>{big}</span>
      </span>
      <span className={styles.demo} aria-hidden="true">
        Demo
      </span>
    </button>
  );
}
