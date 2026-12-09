import type Stripe from 'stripe';

/** POST body of the `checkout` Function URL (docs/contracts.md). */
export type CheckoutRequest = {
  priceId: string;
  /** key = question order as string ("1".."4") → selected option values */
  answers: Record<string, string[]>;
};

export type ValidationResult =
  | { ok: true; value: CheckoutRequest }
  | { ok: false; error: 'invalid_request' };

// Size limits: the quiz has 4 questions with a handful of options each, so anything
// larger is not our client. Keeps metadata small and bounds the work per request.
export const LIMITS = {
  maxPriceIdLength: 255,
  maxAnswerKeys: 10,
  maxKeyLength: 64,
  maxValuesPerAnswer: 10,
  maxValueLength: 64,
} as const;

/** Stripe metadata values are limited to 500 characters. */
export const METADATA_VALUE_MAX = 500;

const INVALID: ValidationResult = { ok: false, error: 'invalid_request' };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parses and validates the raw request body. Pure: no env, no I/O.
 * The priceId allow-list check is separate (it depends on config, and maps to `invalid_price`).
 */
export function validateRequest(rawBody: string): ValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return INVALID;
  }
  if (!isPlainObject(parsed)) return INVALID;

  const { priceId, answers } = parsed;
  if (typeof priceId !== 'string' || priceId.length === 0) return INVALID;
  if (priceId.length > LIMITS.maxPriceIdLength) return INVALID;
  if (!isPlainObject(answers)) return INVALID;

  const keys = Object.keys(answers);
  if (keys.length > LIMITS.maxAnswerKeys) return INVALID;

  const clean: Record<string, string[]> = {};
  for (const key of keys) {
    if (key.length > LIMITS.maxKeyLength) return INVALID;
    const values = answers[key];
    if (!Array.isArray(values) || values.length > LIMITS.maxValuesPerAnswer) return INVALID;
    for (const v of values) {
      if (typeof v !== 'string' || v.length > LIMITS.maxValueLength) return INVALID;
    }
    clean[key] = values as string[];
  }

  return { ok: true, value: { priceId, answers: clean } };
}

/** Parses `ALLOWED_PRICE_IDS` (comma-separated, whitespace tolerated). */
export function parseAllowList(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

/** Truncates to `max` characters without splitting a surrogate pair (emoji etc.). */
export function truncate(value: string, max = METADATA_VALUE_MAX): string {
  if (value.length <= max) return value;
  return Array.from(value).slice(0, max).join('');
}

/**
 * Session metadata per contract: `monkey` (species), `age`, `problems`, `goals`
 * (multi-selects comma-joined), from answer keys "1".."4". Empty values are omitted —
 * in Stripe an empty metadata value means "unset", so we don't send them at all.
 */
export function buildMetadata(answers: Record<string, string[]>): Record<string, string> {
  const fields: Array<[name: string, key: string]> = [
    ['monkey', '1'],
    ['age', '2'],
    ['problems', '3'],
    ['goals', '4'],
  ];
  const metadata: Record<string, string> = {};
  for (const [name, key] of fields) {
    const joined = truncate((answers[key] ?? []).join(','));
    if (joined) metadata[name] = joined;
  }
  return metadata;
}

const stripSlash = (url: string) => url.replace(/\/+$/, '');

/**
 * Base URL Stripe sends the user back to. The browser's Origin is used only when it is
 * allow-listed (the same list as the Function URL CORS), so a caller can't turn
 * success_url into an open redirect. Anything else falls back to WEB_URL. Pure.
 */
export function resolveReturnBase(
  origin: string | undefined,
  allowedOrigins: Set<string>,
  fallback: string,
): string {
  if (origin) {
    const o = stripSlash(origin.trim());
    for (const allowed of allowedOrigins) if (stripSlash(allowed) === o) return o;
  }
  return stripSlash(fallback);
}

/** Builds the Checkout Session params for a subscription. Pure. */
export function buildSessionParams(
  req: CheckoutRequest,
  webUrl: string,
): Stripe.Checkout.SessionCreateParams {
  const base = webUrl.replace(/\/+$/, '');
  return {
    mode: 'subscription',
    line_items: [{ price: req.priceId, quantity: 1 }],
    // {CHECKOUT_SESSION_ID} is a Stripe template literal, substituted on redirect.
    // /success is UX only — the webhook is the source of truth for payment.
    success_url: `${base}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/paywall`,
    metadata: buildMetadata(req.answers),
  };
}
