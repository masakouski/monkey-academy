import { useRef, useState, type FormEvent, type Ref } from 'react';
import type { EmailStep as EmailStepContent } from '../../shared/api/types';
import fieldStyles from './Field.module.css';
import { EMAIL_MAX_LENGTH, isValidEmail } from './validation';

type Props = {
  step: EmailStepContent;
  /** Title with `{name}` already filled in. */
  title: string;
  email: string;
  marketingConsent: boolean;
  onEmailChange: (email: string) => void;
  onConsentChange: (consent: boolean) => void;
  /** Enter in the field with a valid email: same as pressing "Get my plan". */
  onSubmit: () => void;
  headingRef?: Ref<HTMLHeadingElement>;
};

const IDS = {
  input: 'email-input',
  error: 'email-error',
  privacy: 'email-privacy',
  consent: 'email-consent',
};

/**
 * Collects the email (personal data: never logged, never put in a URL).
 * The error appears after blur or on submit, and is linked to the input with aria-describedby.
 */
export function EmailStep({
  step,
  title,
  email,
  marketingConsent,
  onEmailChange,
  onConsentChange,
  onSubmit,
  headingRef,
}: Props) {
  const [touched, setTouched] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const valid = isValidEmail(email);
  const showError = touched && !valid;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) {
      onSubmit();
      return;
    }
    setTouched(true);
    inputRef.current?.focus();
  };

  return (
    <form className={fieldStyles.form} method="post" onSubmit={handleSubmit} noValidate>
      <h1 ref={headingRef} tabIndex={-1} className={fieldStyles.title}>
        {title}
      </h1>
      {step.subtitle && <p className={fieldStyles.subtitle}>{step.subtitle}</p>}
      <div className={fieldStyles.field}>
        <label htmlFor={IDS.input} className={fieldStyles.label}>
          Email
        </label>
        <input
          ref={inputRef}
          id={IDS.input}
          className={fieldStyles.input}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={EMAIL_MAX_LENGTH}
          placeholder={step.placeholder}
          value={email}
          aria-invalid={showError || undefined}
          aria-describedby={showError ? `${IDS.error} ${IDS.privacy}` : IDS.privacy}
          onChange={(e) => onEmailChange(e.target.value)}
          onBlur={() => setTouched(true)}
        />
        {showError && (
          <p id={IDS.error} className={fieldStyles.error} role="alert">
            Please enter a valid email, like name@example.com.
          </p>
        )}
      </div>
      {step.marketingConsentLabel && (
        <label htmlFor={IDS.consent} className={fieldStyles.checkbox}>
          <input
            id={IDS.consent}
            type="checkbox"
            name="marketingConsent"
            checked={marketingConsent}
            onChange={(e) => onConsentChange(e.target.checked)}
          />
          <span>{step.marketingConsentLabel}</span>
        </label>
      )}
      <p id={IDS.privacy} className={fieldStyles.privacy}>
        {step.privacyNote}
      </p>
    </form>
  );
}
