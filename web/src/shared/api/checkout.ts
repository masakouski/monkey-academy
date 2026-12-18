import type { CheckoutErrorResponse, CheckoutRequest, CheckoutResponse } from './types';

export class CheckoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CheckoutError';
  }
}

const MESSAGES: Record<CheckoutErrorResponse['error'], string> = {
  invalid_request: 'Something about this request looks off. Please refresh and try again.',
  invalid_price: 'This plan is not available right now. Please pick another one.',
  internal: 'Our payment service hiccuped. Please try again in a moment.',
};

/** Trimmed values, empty ones dropped (kind 'text' answers are typed by hand). */
function cleanAnswers(answers: Record<string, string[]>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [slug, values] of Object.entries(answers)) {
    const kept = values.map((v) => v.trim()).filter(Boolean);
    if (kept.length > 0) out[slug] = kept;
  }
  return out;
}

/**
 * POSTs to the `checkout` Lambda (docs/contracts.md) and resolves with the Stripe Checkout URL.
 * The caller does the redirect. Throws CheckoutError with a human-readable message.
 * The email travels only in this request body: never logged, never in a URL.
 */
export async function startCheckout(request: CheckoutRequest): Promise<string> {
  const endpoint = import.meta.env.VITE_CHECKOUT_URL;
  if (!endpoint) throw new CheckoutError('Checkout not configured.');

  const body: CheckoutRequest = {
    priceId: request.priceId,
    answers: cleanAnswers(request.answers),
    email: request.email.trim(),
    funnelUserId: request.funnelUserId,
    marketingConsent: request.marketingConsent === true,
  };
  // Only the tier travels; the server maps it to a coupon through its own allow-list.
  if (request.giftTier === 10 || request.giftTier === 15 || request.giftTier === 20) body.giftTier = request.giftTier;
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new CheckoutError('Could not reach the payment service. Check your connection and try again.');
  }

  const payload: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    const code = (payload as Partial<CheckoutErrorResponse> | null)?.error;
    // hasOwn: an unexpected code (e.g. 405 `method_not_allowed`, or "toString") falls back to `internal`.
    throw new CheckoutError(code && Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : MESSAGES.internal);
  }

  const url = (payload as Partial<CheckoutResponse> | null)?.url;
  if (typeof url !== 'string' || !url.startsWith('https://')) {
    throw new CheckoutError(MESSAGES.internal);
  }
  return url;
}
