import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckoutError, startCheckout } from './checkout';

const ENDPOINT = 'https://checkout.lambda-url.eu-north-1.on.aws/';
const answers = { species: ['capuchin'], goals: ['tricks'] };
const FUNNEL_USER_ID = '1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b';
const request = (priceId = 'price_x') => ({
  priceId,
  answers,
  email: 'kim@example.com',
  funnelUserId: FUNNEL_USER_ID,
  marketingConsent: false,
});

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

  it('POSTs the contract body as JSON and resolves with the Stripe url', async () => {
    const fetchFn = mockFetch(200, { url: 'https://checkout.stripe.com/c/pay/cs_test_1' });

    await expect(startCheckout(request('price_fixture_monthly'))).resolves.toBe(
      'https://checkout.stripe.com/c/pay/cs_test_1',
    );
    expect(fetchFn).toHaveBeenCalledWith(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        priceId: 'price_fixture_monthly',
        answers,
        email: 'kim@example.com',
        funnelUserId: FUNNEL_USER_ID,
        marketingConsent: false,
      }),
    });
  });

  it('trims the email and text answers, drops empty answers and keeps consent', async () => {
    const fetchFn = mockFetch(200, { url: 'https://checkout.stripe.com/c/pay/cs_test_1' });
    await startCheckout({
      ...request(),
      answers: { name: ['  Banana '], species: ['capuchin'], goals: [] },
      email: '  kim@example.com ',
      marketingConsent: true,
    });
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(ENDPOINT); // the email never goes into the URL
    expect(JSON.parse(init.body as string)).toEqual({
      priceId: 'price_x',
      answers: { name: ['Banana'], species: ['capuchin'] },
      email: 'kim@example.com',
      funnelUserId: FUNNEL_USER_ID,
      marketingConsent: true,
    });
  });

  it('sends giftTier only when one was won', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/pay/cs_1' })));
    vi.stubGlobal('fetch', fetchFn);
    await startCheckout({ ...request(), giftTier: 15 });
    await startCheckout(request());
    await startCheckout({ ...request(), giftTier: 33 as never });
    const bodies = (fetchFn.mock.calls as unknown as [string, RequestInit][]).map(([, init]) => JSON.parse(init.body as string));
    expect(bodies[0]).toEqual({ ...request(), giftTier: 15 });
    expect(bodies[1]).toEqual(request());
    expect('giftTier' in bodies[1]).toBe(false);
    expect('giftTier' in bodies[2]).toBe(false); // never forward a value outside the tier list
  });

  it.each([
    ['invalid_price', 400, /plan is not available/i],
    ['invalid_request', 400, /request looks off/i],
    ['internal', 500, /payment service hiccuped/i],
  ] as const)('maps error code %s to a friendly message', async (code, status, message) => {
    mockFetch(status, { error: code });
    const err = await errorOf(startCheckout(request()));
    expect(err.message).toMatch(message);
  });

  it.each([
    ['unknown code (405)', 405, { error: 'method_not_allowed' }],
    ['prototype key', 400, { error: 'toString' }],
    ['non-JSON body', 502, 'Bad Gateway'],
  ])('falls back to the internal message for %s', async (_label, status, body) => {
    mockFetch(status, body);
    const err = await errorOf(startCheckout(request()));
    expect(err.message).toMatch(/payment service hiccuped/i);
  });

  it('rejects a 200 response without an https url', async () => {
    mockFetch(200, { url: 'javascript:alert(1)' });
    const err = await errorOf(startCheckout(request()));
    expect(err.message).toMatch(/payment service hiccuped/i);
  });

  it('reports network failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const err = await errorOf(startCheckout(request()));
    expect(err.message).toMatch(/could not reach/i);
  });

  it('fails without calling fetch when VITE_CHECKOUT_URL is not set', async () => {
    vi.stubEnv('VITE_CHECKOUT_URL', '');
    const fetchFn = mockFetch(200, {});
    const err = await errorOf(startCheckout(request()));
    expect(err.message).toBe('Checkout not configured.');
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
