import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckoutError, startCheckout } from './checkout';

const ENDPOINT = 'https://checkout.lambda-url.eu-north-1.on.aws/';
const answers = { '1': ['capuchin'], '4': ['tricks'] };

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

async function errorOf(p: Promise<unknown>): Promise<CheckoutError> {
  try {
    await p;
  } catch (err) {
    expect(err).toBeInstanceOf(CheckoutError);
    return err as CheckoutError;
  }
  throw new Error('expected startCheckout to reject');
}

describe('startCheckout', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_CHECKOUT_URL', ENDPOINT);
  });

  it('POSTs { priceId, answers } as JSON and resolves with the Stripe url', async () => {
    const fetchFn = mockFetch(200, { url: 'https://checkout.stripe.com/c/pay/cs_test_1' });

    await expect(startCheckout('price_fixture_monthly', answers)).resolves.toBe(
      'https://checkout.stripe.com/c/pay/cs_test_1',
    );
    expect(fetchFn).toHaveBeenCalledWith(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ priceId: 'price_fixture_monthly', answers }),
    });
  });

  it.each([
    ['invalid_price', 400, /plan is not available/i],
    ['invalid_request', 400, /request looks off/i],
    ['internal', 500, /payment service hiccuped/i],
  ] as const)('maps error code %s to a friendly message', async (code, status, message) => {
    mockFetch(status, { error: code });
    const err = await errorOf(startCheckout('price_x', answers));
    expect(err.message).toMatch(message);
  });

  it.each([
    ['unknown code (405)', 405, { error: 'method_not_allowed' }],
    ['prototype key', 400, { error: 'toString' }],
    ['non-JSON body', 502, 'Bad Gateway'],
  ])('falls back to the internal message for %s', async (_label, status, body) => {
    mockFetch(status, body);
    const err = await errorOf(startCheckout('price_x', answers));
    expect(err.message).toMatch(/payment service hiccuped/i);
  });

  it('rejects a 200 response without an https url', async () => {
    mockFetch(200, { url: 'javascript:alert(1)' });
    const err = await errorOf(startCheckout('price_x', answers));
    expect(err.message).toMatch(/payment service hiccuped/i);
  });

  it('reports network failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const err = await errorOf(startCheckout('price_x', answers));
    expect(err.message).toMatch(/could not reach/i);
  });

  it('fails without calling fetch when VITE_CHECKOUT_URL is not set', async () => {
    vi.stubEnv('VITE_CHECKOUT_URL', '');
    const fetchFn = mockFetch(200, {});
    const err = await errorOf(startCheckout('price_x', answers));
    expect(err.message).toBe('Checkout not configured.');
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
