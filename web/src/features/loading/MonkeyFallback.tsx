import styles from './LoadingPage.module.css';

/**
 * CSS-only stand-in: shown while the Lottie chunk loads and when the .lottie file is missing.
 * Kept in its own module so LoadingPage can import it without pulling the Lottie runtime into the main bundle.
 */
export function MonkeyFallback() {
  return (
    <div className={styles.fallback} aria-hidden="true">
      <span className={styles.fallbackMonkey}>🐒</span>
    </div>
  );
}
