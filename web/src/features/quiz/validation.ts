/** Pure input rules shared by the quiz steps and the paywall guard. Mirrors the checkout Lambda's checks. */

export const NAME_MAX_LENGTH = 20;
export const EMAIL_MAX_LENGTH = 254;

/** local@domain.tld — no spaces, one "@", at least one dot in the domain, no empty labels. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/** Upper-cases the first letter only ("mcKenzie" → "McKenzie", not "Mckenzie"). */
export function capitalizeFirst(value: string): string {
  const [first = '', ...rest] = Array.from(value);
  return first.toLocaleUpperCase() + rest.join('');
}

/** Trimmed, first letter upper-cased. The checkout Lambda applies the same rule. */
export function normalizeName(raw: string | undefined | null): string {
  return capitalizeFirst((raw ?? '').trim());
}

export function isValidName(raw: string | undefined | null): boolean {
  const name = normalizeName(raw);
  return name.length >= 1 && name.length <= NAME_MAX_LENGTH;
}

export function normalizeEmail(raw: string | undefined | null): string {
  return (raw ?? '').trim();
}

export function isValidEmail(raw: string | undefined | null): boolean {
  const email = normalizeEmail(raw);
  return email.length > 0 && email.length <= EMAIL_MAX_LENGTH && EMAIL_SHAPE.test(email);
}
