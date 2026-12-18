import type { Plan } from '../../shared/api/types';
import type { GiftTier } from '../gift/giftTier';
import { discountedAmount, formatMoney, hasAmount, perMonthAmount, periodLabel, renewalText } from './pricing';
import styles from './PlanOption.module.css';

type Props = {
  plan: Plan;
  checked: boolean;
  name: string;
  onSelect: (planId: string) => void;
  /** Won on /gift: shows the discounted first payment. */
  giftTier?: GiftTier | null;
};

export function PlanOption({ plan, checked, name, onSelect, giftTier = null }: Props) {
  const id = `${name}-${plan.documentId}`;
  const priced = hasAmount(plan);
  const discounted = priced && giftTier !== null;
  const period = periodLabel(plan.period);
  // The seed names plans by length ("3 months"); don't print the same words twice.
  const showPeriod = period.toLowerCase() !== plan.name.trim().toLowerCase();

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
        <span className={styles.info}>
          <span className={styles.name}>{plan.name}</span>
          {showPeriod && <span className={styles.period}>{period}</span>}
        </span>
        <span className={styles.prices}>
          {discounted ? (
            <>
              <s className={styles.oldPrice}>
                <span className="visually-hidden">Regular price </span>
                {plan.priceLabel}
              </s>
              <span className={styles.price}>
                <span className="visually-hidden">First payment </span>
                {formatMoney(discountedAmount(plan.priceAmount, giftTier), plan.currency)}
              </span>
            </>
          ) : (
            <span className={styles.price}>{plan.priceLabel}</span>
          )}
          {priced && (
            <span className={styles.perMonth}>{formatMoney(perMonthAmount(plan), plan.currency)} / month</span>
          )}
        </span>
      </span>
      {discounted && <span className={styles.renewal}>{renewalText(plan)}</span>}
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
