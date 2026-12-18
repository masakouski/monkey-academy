import type Stripe from 'stripe';

/** POST body of the `checkout` Function URL (docs/contracts.md). */
export type CheckoutRequest = {
  priceId: string;
  /** key = question slug (e.g. `species`) → selected option values (kind 'text': one string) */
  answers: Record<string, string[]>;
  /** Trimmed. PII: goes to Stripe as `customer_email` only — never into metadata, logs or Jira. */
  email: string;
  /** UUID generated in the browser; becomes the session's `client_reference_id`. */
  funnelUserId: string;
  marketingConsent: boolean;
  /** Gift box tier won on /gift. Absent → no discount. The server maps it to a coupon (GIFT_COUPONS). */
  giftTier?: GiftTier;
};

/** Gift box discount tiers, percent off the first payment (docs/contracts.md). */
export const GIFT_TIERS = [10, 15, 20] as const;
export type GiftTier = (typeof GIFT_TIERS)[number];

function isGiftTier(value: unknown): value is GiftTier {
  return typeof value === 'number' && (GIFT_TIERS as readonly number[]).includes(value);
}

export type ValidationResult =
  | { ok: true; value: CheckoutRequest }
  | { ok: false; error: 'invalid_request' };

// Size limits: the quiz has ~8 questions with a handful of options each, so anything
// larger is not our client. Keeps metadata small and bounds the work per request.
export const LIMITS = {
  maxPriceIdLength: 255,
  maxAnswerKeys: 10,
  maxKeyLength: 64,
  maxValuesPerAnswer: 10,
  maxValueLength: 64,
  maxEmailLength: 254,
  maxNameLength: 20,
} as const;

/** Question slug, same rule as the CMS (docs/contracts.md). */
export const SLUG_RE = /^[a-z][a-zA-Z0-9]{0,31}$/;
/** Deliberately loose `local@domain.tld` shape check; Stripe does the real validation. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  const { priceId, answers, email: rawEmail, funnelUserId, marketingConsent, giftTier } = parsed;
  if (typeof priceId !== 'string' || priceId.length === 0) return INVALID;
  if (priceId.length > LIMITS.maxPriceIdLength) return INVALID;
  if (!isPlainObject(answers)) return INVALID;

  if (typeof rawEmail !== 'string') return INVALID;
  const email = rawEmail.trim();
  if (email.length > LIMITS.maxEmailLength || !EMAIL_RE.test(email)) return INVALID;
  if (typeof funnelUserId !== 'string' || !UUID_RE.test(funnelUserId)) return INVALID;
  if (typeof marketingConsent !== 'boolean') return INVALID;
  // Optional, but when sent it must be exactly the number 10, 15 or 20 ("15", 12, null → invalid).
  if (giftTier !== undefined && !isGiftTier(giftTier)) return INVALID;

  const keys = Object.keys(answers);
  if (keys.length > LIMITS.maxAnswerKeys) return INVALID;

  const clean: Record<string, string[]> = {};
  for (const key of keys) {
    if (key.length > LIMITS.maxKeyLength || !SLUG_RE.test(key)) return INVALID;
    const values = answers[key];
    if (!Array.isArray(values) || values.length > LIMITS.maxValuesPerAnswer) return INVALID;
    for (const v of values) {
      if (typeof v !== 'string' || v.length > LIMITS.maxValueLength) return INVALID;
    }
    clean[key] = values as string[];
  }

  // kind 'text' (the monkey's name): one trimmed value, 1–20 chars, first letter upper-cased (docs/contracts.md).
  if ('name' in clean) {
    const [name, ...rest] = clean.name;
    const trimmed = name?.trim() ?? '';
    if (rest.length > 0 || trimmed.length < 1 || Array.from(trimmed).length > LIMITS.maxNameLength) return INVALID;
    const [first = '', ...restChars] = Array.from(trimmed);
    clean.name = [first.toLocaleUpperCase() + restChars.join('')];
  }

  const value: CheckoutRequest = { priceId, answers: clean, email, funnelUserId, marketingConsent };
  if (giftTier !== undefined) value.giftTier = giftTier;
  return { ok: true, value };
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

/**
 * Parses `GIFT_COUPONS`: comma-separated `tier:couponId` pairs, e.g.
 * `10:monkey-gift-10,15:monkey-gift-15,20:monkey-gift-20`. Whitespace is tolerated; malformed
 * entries (unknown tier, missing/empty coupon id, no colon) are ignored. Later duplicates win.
 * The coupon id is chosen here, by the server — the browser only names the tier.
 */
export function parseGiftCoupons(raw: string | undefined): Map<GiftTier, string> {
  const coupons = new Map<GiftTier, string>();
  for (const entry of (raw ?? '').split(',')) {
    const sep = entry.indexOf(':');
    if (sep < 0) continue;
    const tierText = entry.slice(0, sep).trim();
    const coupon = entry.slice(sep + 1).trim();
    // Exact spelling only ("10", not "010" or "1e1").
    const tier = GIFT_TIERS.find((t) => String(t) === tierText);
    if (tier === undefined || coupon.length === 0 || /\s|:/.test(coupon)) continue;
    coupons.set(tier, coupon);
  }
  return coupons;
}

/** Truncates to `max` characters without splitting a surrogate pair (emoji etc.). */
export function truncate(value: string, max = METADATA_VALUE_MAX): string {
  if (value.length <= max) return value;
  return Array.from(value).slice(0, max).join('');
}

/**
 * Session metadata per contract, mapped by question slug: `monkey` ← `species`, then
 * `sex`, `name`, `age`, `temperament`, `problems`, `goals`, `dailyTime` (multi-selects
 * comma-joined), plus `consent` ("true"/"false") and `giftTier` ("10"/"15"/"20", only when present). Unknown slugs are ignored. Empty values
 * are omitted — in Stripe an empty metadata value means "unset", so we don't send them.
 * The email is never put here (metadata shows up in the Dashboard, webhooks and Jira).
 */
export function buildMetadata(
  req: Pick<CheckoutRequest, 'answers' | 'marketingConsent' | 'giftTier'>,
): Record<string, string> {
  const fields: Array<[name: string, slug: string]> = [
    ['monkey', 'species'],
    ['sex', 'sex'],
    ['name', 'name'],
    ['age', 'age'],
    ['temperament', 'temperament'],
    ['problems', 'problems'],
    ['goals', 'goals'],
    ['dailyTime', 'dailyTime'],
  ];
  const metadata: Record<string, string> = {};
  for (const [name, slug] of fields) {
    const joined = truncate((req.answers[slug] ?? []).join(','));
    if (joined) metadata[name] = joined;
  }
  metadata.consent = String(req.marketingConsent);
  if (req.giftTier !== undefined) metadata.giftTier = String(req.giftTier);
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

/**
 * Builds the Checkout Session params for a subscription. Pure.
 * `giftCoupon` is the coupon id already resolved from the allow-list (never from the request);
 * with it the session gets `discounts: [{ coupon }]`, without it no `discounts` key at all.
 * Note: `allow_promotion_codes` is not set — Stripe rejects it together with `discounts`.
 */
export function buildSessionParams(
  req: CheckoutRequest,
  webUrl: string,
  giftCoupon?: string,
): Stripe.Checkout.SessionCreateParams {
  const base = webUrl.replace(/\/+$/, '');
  const params: Stripe.Checkout.SessionCreateParams = {
    mode: 'subscription',
    line_items: [{ price: req.priceId, quantity: 1 }],
    // {CHECKOUT_SESSION_ID} is a Stripe template literal, substituted on redirect.
    // /success is UX only — the webhook is the source of truth for payment.
    success_url: `${base}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/paywall`,
    // Prefills Stripe's page; Stripe then stores it on the Customer. Not in metadata.
    customer_email: req.email,
    // Links the session (and, via the webhook, the subscriber) to the funnel user.
    client_reference_id: req.funnelUserId,
    metadata: buildMetadata(req),
  };
  if (giftCoupon) params.discounts = [{ coupon: giftCoupon }];
  return params;
}
