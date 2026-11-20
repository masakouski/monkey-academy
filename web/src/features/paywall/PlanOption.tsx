import type { Plan } from '../../shared/api/types';
import styles from './PlanOption.module.css';

type Props = {
  plan: Plan;
  checked: boolean;
  name: string;
  onSelect: (planId: string) => void;
};

const PERIOD_LABEL: Record<Plan['period'], string> = { month: 'month', year: 'year' };

export function PlanOption({ plan, checked, name, onSelect }: Props) {
  const id = `${name}-${plan.documentId}`;
  return (
    <label htmlFor={id} className={styles.card} data-highlighted={plan.highlighted || undefined}>
      <input
        id={id}
        className={styles.input}
        type="radio"
        name={name}
        value={plan.documentId}
        checked={checked}
        onChange={() => onSelect(plan.documentId)}
      />
      {plan.highlighted && <span className={styles.badge}>Most popular</span>}
      <span className={styles.head}>
        <span className={styles.radio} aria-hidden="true" />
        <span className={styles.name}>{plan.name}</span>
        <span className={styles.price}>
          {plan.priceLabel}
          <span className={styles.period}> / {PERIOD_LABEL[plan.period]}</span>
        </span>
      </span>
      {plan.features.length > 0 && (
        <ul className={styles.features}>
          {plan.features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
    </label>
  );
}
