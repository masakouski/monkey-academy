import { Button } from './Button';
import styles from './StatusMessage.module.css';

type Props =
  | { kind: 'loading'; message?: string }
  | { kind: 'error'; message: string; onRetry?: () => void };

export function StatusMessage(props: Props) {
  if (props.kind === 'loading') {
    return (
      <div className={styles.box} role="status">
        <span className={styles.dot} aria-hidden="true">🍌</span>
        <p>{props.message ?? 'Loading…'}</p>
      </div>
    );
  }
  return (
    <div className={`${styles.box} ${styles.error}`} role="alert">
      <p className={styles.title}>Oops, a monkey unplugged something.</p>
      <p>{props.message}</p>
      {props.onRetry && (
        <Button variant="ghost" onClick={props.onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
