import type { Ref } from 'react';
import type { QuestionStep as Question } from '../../shared/api/types';
import styles from './QuestionStep.module.css';

type Props = {
  question: Question;
  /** Title with `{name}` already filled in. */
  title: string;
  selected: string[];
  onChange: (values: string[]) => void;
  headingRef?: Ref<HTMLHeadingElement>;
};

/** Native radio (single) / checkbox (multi) group inside a fieldset — the legend holds the focusable heading. */
export function QuestionStep({ question, title, selected, onChange, headingRef }: Props) {
  const isMulti = question.kind === 'multi';
  const name = `q-${question.documentId}`;
  const hintId = `${name}-hint`;

  const toggle = (value: string, checked: boolean) => {
    if (!isMulti) {
      onChange([value]);
      return;
    }
    onChange(checked ? [...selected, value] : selected.filter((v) => v !== value));
  };

  return (
    <fieldset className={styles.fieldset} aria-describedby={hintId}>
      <legend className={styles.legend}>
        <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
          {title}
        </h1>
      </legend>
      <p id={hintId} className={styles.hint}>
        {isMulti ? 'Pick all that apply' : 'Pick one'}
      </p>
      <div className={styles.options}>
        {question.options.map((opt) => {
          const id = `${name}-${opt.value}`;
          const checked = selected.includes(opt.value);
          return (
            <label key={opt.value} htmlFor={id} className={styles.option} data-kind={question.kind}>
              <input
                id={id}
                className={styles.input}
                type={isMulti ? 'checkbox' : 'radio'}
                name={name}
                value={opt.value}
                checked={checked}
                onChange={(e) => toggle(opt.value, e.target.checked)}
              />
              {opt.emoji && (
                <span className={styles.emoji} aria-hidden="true">
                  {opt.emoji}
                </span>
              )}
              <span className={styles.label}>{opt.label}</span>
              <span className={styles.mark} aria-hidden="true" />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
