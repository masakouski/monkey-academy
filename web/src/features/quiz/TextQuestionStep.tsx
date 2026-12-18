import { useState, type FormEvent, type Ref } from 'react';
import type { QuestionStep } from '../../shared/api/types';
import fieldStyles from './Field.module.css';
import { capitalizeFirst, isValidName, NAME_MAX_LENGTH } from './validation';

type Props = {
  question: QuestionStep;
  /** Title with `{name}` already filled in. */
  title: string;
  value: string;
  onChange: (value: string) => void;
  /** Enter in the field: same as pressing Next (the caller re-checks validity). */
  onSubmit: () => void;
  headingRef?: Ref<HTMLHeadingElement>;
};

/** Kind 'text' (the monkey's name): one labelled input, trimmed, 1–20 characters. */
export function TextQuestionStep({ question, title, value, onChange, onSubmit, headingRef }: Props) {
  const [touched, setTouched] = useState(false);
  const base = `q-${question.documentId}`;
  const ids = { heading: `${base}-title`, input: `${base}-input`, hint: `${base}-hint`, error: `${base}-error` };
  const showError = touched && !isValidName(value);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isValidName(value)) onSubmit();
    else setTouched(true);
  };

  return (
    <form className={fieldStyles.form} method="post" onSubmit={handleSubmit} noValidate>
      <h1 ref={headingRef} id={ids.heading} tabIndex={-1} className={fieldStyles.title}>
        {title}
      </h1>
      <div className={fieldStyles.field}>
        <label htmlFor={ids.input} className={fieldStyles.label}>
          Name
        </label>
        <input
          id={ids.input}
          className={fieldStyles.input}
          type="text"
          name={question.slug}
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          maxLength={NAME_MAX_LENGTH}
          placeholder={question.placeholder ?? undefined}
          value={value}
          aria-invalid={showError || undefined}
          aria-describedby={showError ? `${ids.hint} ${ids.error}` : ids.hint}
          // Capitalise as they type (desktop keyboards don't auto-capitalise); leading spaces are trimmed on Next.
          onChange={(e) => onChange(capitalizeFirst(e.target.value))}
          onBlur={() => setTouched(true)}
        />
        <p id={ids.hint} className={fieldStyles.hint}>
          Up to {NAME_MAX_LENGTH} characters
        </p>
        {showError && (
          <p id={ids.error} className={fieldStyles.error} role="alert">
            Please enter a name.
          </p>
        )}
      </div>
    </form>
  );
}
