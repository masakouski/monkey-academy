/** Pure input rules shared by the quiz steps and the paywall guard. Mirrors the checkout Lambda's checks. */

export const NAME_MAX_LENGTH = 20;
export const EMAIL_MAX_LENGTH = 254;

/** local@domain.tld — no spaces, one "@", at least one dot in the domain, no empty labels. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export function normalizeName(raw: string | undefined | null): string {
  return (raw ?? '').trim();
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
