import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeEvent } from '../test-utils.js';

// --- mocks (hoisted above the imports by vitest) ---
const { mockCreate, mockGetSecret, stripeCtor } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockGetSecret: vi.fn(),
  stripeCtor: vi.fn(),
}));

vi.mock('stripe', () => ({
  default: class FakeStripe {
    checkout = { sessions: { create: mockCreate } };
    constructor(key: string, config?: unknown) {
      stripeCtor(key, config);
    }
  },
}));

vi.mock('../shared/ssm.js', () => ({ getSecret: mockGetSecret }));

import { handler } from './index.js';
import { __resetStripeClient } from './stripe-client.js';

const PRICE = 'price_month_123';
const ENV = {
  STRIPE_SECRET_PARAM: '/monkey-academy/dev/stripe-secret-key',
  ALLOWED_PRICE_IDS: `${PRICE}, price_year_456`,
  WEB_URL: 'http://localhost:5173/',
  GIFT_COUPONS: '10:monkey-gift-10, 15:monkey-gift-15, 20:monkey-gift-20',
};

const EMAIL = 'jane.doe@example.com';
const FUNNEL_USER_ID = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

const validBody = {
  priceId: PRICE,
  answers: {
    species: ['capuchin'],
    sex: ['male'],
    name: ['Banana'],
    age: ['youngster'],
    temperament: ['calm'],
    problems: ['biting', 'screaming'],
    goals: ['tricks'],
    dailyTime: ['10'],
  },
  email: EMAIL,
  funnelUserId: FUNNEL_USER_ID,
  marketingConsent: true,
};

const post = (body: string, isBase64Encoded = false) =>
  handler(makeEvent('POST', { body, isBase64Encoded }));
const parse = (res: { body?: string }) => JSON.parse(res.body ?? '');

describe('checkout handler', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
    __resetStripeClient();
    mockGetSecret.mockResolvedValue('sk_test_fake');
    mockCreate.mockResolvedValue({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    mockCreate.mockReset();
    mockGetSecret.mockReset();
    stripeCtor.mockReset();
  });

  it('returns 405 on GET', async () => {
    const res = await handler(makeEvent('GET'));
    expect(res.statusCode).toBe(405);
    expect(res.headers?.allow).toBe('POST');
    expect(parse(res)).toEqual({ error: 'method_not_allowed' });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('returns 400 invalid_request on malformed JSON', async () => {
    const res = await post('{not json');
    expect(res.statusCode).toBe(400);
    expect(parse(res)).toEqual({ error: 'invalid_request' });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('returns 400 invalid_request on wrong shape', async () => {
    const res = await post(JSON.stringify({ ...validBody, answers: { species: 'capuchin' } }));
    expect(res.statusCode).toBe(400);
    expect(parse(res)).toEqual({ error: 'invalid_request' });
  });

  it('returns 400 invalid_price for a priceId not in the allow-list', async () => {
    const res = await post(JSON.stringify({ ...validBody, priceId: 'price_evil' }));
    expect(res.statusCode).toBe(400);
    expect(parse(res)).toEqual({ error: 'invalid_price' });
    expect(mockGetSecret).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('creates a subscription session and returns its url (happy path)', async () => {
    const res = await post(JSON.stringify(validBody));

    expect(res.statusCode).toBe(200);
    expect(parse(res)).toEqual({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' });
    expect(mockGetSecret).toHaveBeenCalledWith(ENV.STRIPE_SECRET_PARAM);
    expect(stripeCtor).toHaveBeenCalledWith('sk_test_fake', expect.any(Object));
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockCreate).toHaveBeenCalledWith({
      mode: 'subscription',
      line_items: [{ price: PRICE, quantity: 1 }],
      success_url: 'http://localhost:5173/success?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'http://localhost:5173/paywall',
      customer_email: EMAIL,
      client_reference_id: FUNNEL_USER_ID,
      metadata: {
        monkey: 'capuchin',
        sex: 'male',
        name: 'Banana',
        age: 'youngster',
        temperament: 'calm',
        problems: 'biting,screaming',
        goals: 'tricks',
        dailyTime: '10',
        consent: 'true',
      },
    });
  });

  it('returns 400 invalid_request on a bad email, uuid or consent', async () => {
    for (const patch of [
      { email: 'not-an-email' },
      { funnelUserId: 'nope' },
      { marketingConsent: 'yes' },
      { answers: { '1': ['capuchin'] } },
    ]) {
      const res = await post(JSON.stringify({ ...validBody, ...patch }));
      expect(res.statusCode).toBe(400);
      expect(parse(res)).toEqual({ error: 'invalid_request' });
    }
    expect(mockCreate).not.toHaveBeenCalled();
  });

  describe('never logs the email', () => {
    // Every console channel the logger can write to, across success, validation and error paths.
    const allOutput = () =>
      [console.log, console.warn, console.error, console.info, console.debug]
        .flatMap((fn) => (vi.isMockFunction(fn) ? fn.mock.calls : []))
        .map((args) => args.map(String).join(' '))
        .join('\n');

    beforeEach(() => {
      vi.spyOn(console, 'info').mockImplementation(() => {});
      vi.spyOn(console, 'debug').mockImplementation(() => {});
    });

    it.each<[string, () => void, Record<string, unknown>, number]>([
      ['success', () => {}, {}, 200],
      ['invalid request (bad uuid)', () => {}, { funnelUserId: 'bad' }, 400],
      ['invalid request (bad email)', () => {}, { email: `${EMAIL} x` }, 400],
      ['invalid price', () => {}, { priceId: 'price_evil' }, 400],
      ['invalid gift tier', () => {}, { giftTier: 12 }, 400],
      ['gift tier not in GIFT_COUPONS', () => vi.stubEnv('GIFT_COUPONS', ''), { giftTier: 15 }, 400],
      ['success with a gift tier', () => {}, { giftTier: 15 }, 200],
      [
        'Stripe error that echoes the email in its message',
        () =>
          mockCreate.mockRejectedValue(
            Object.assign(new Error(`Invalid email address: ${EMAIL}`), {
              type: 'StripeInvalidRequestError',
              code: 'email_invalid',
              statusCode: 400,
              requestId: 'req_stripe_2',
              param: 'customer_email',
              raw: { message: `Invalid email address: ${EMAIL}` },
            }),
          ),
        {},
        500,
      ],
      ['SSM error', () => mockGetSecret.mockRejectedValueOnce(new Error('AccessDenied')), {}, 500],
      [
        'session without url',
        () => mockCreate.mockResolvedValue({ id: 'cs_test_3', url: null, customer_email: EMAIL }),
        {},
        500,
      ],
    ])('%s', async (_label, arrange, patch, status) => {
      arrange();
      const res = await post(JSON.stringify({ ...validBody, ...patch }));
      expect(res.statusCode).toBe(status);
      const out = allOutput();
      expect(out.length).toBeGreaterThan(0); // the path did log something
      expect(out).not.toContain(EMAIL);
      expect(out).not.toContain('jane.doe');
    });
  });

  describe('gift tier', () => {
    const lastParams = () => mockCreate.mock.calls.at(-1)?.[0];

    it.each([
      [10, 'monkey-gift-10'],
      [15, 'monkey-gift-15'],
      [20, 'monkey-gift-20'],
    ])('maps tier %i to coupon %s via GIFT_COUPONS', async (giftTier, coupon) => {
      const res = await post(JSON.stringify({ ...validBody, giftTier }));
      expect(res.statusCode).toBe(200);
      const params = lastParams();
      expect(params.discounts).toEqual([{ coupon }]);
      expect(params.metadata.giftTier).toBe(String(giftTier));
      expect(params).not.toHaveProperty('allow_promotion_codes');
    });

    it('sends no discounts and no giftTier metadata without a tier', async () => {
      await post(JSON.stringify(validBody));
      const params = lastParams();
      expect(params).not.toHaveProperty('discounts');
      expect(params.metadata).not.toHaveProperty('giftTier');
    });

    it('works without GIFT_COUPONS when no tier is sent', async () => {
      vi.stubEnv('GIFT_COUPONS', '');
      const res = await post(JSON.stringify(validBody));
      expect(res.statusCode).toBe(200);
    });

    it('returns 400 invalid_request for a tier that is not configured (env unset), before Stripe', async () => {
      vi.stubEnv('GIFT_COUPONS', '');
      const warnSpy = vi.mocked(console.warn);
      const res = await post(JSON.stringify({ ...validBody, giftTier: 15 }));
      expect(res.statusCode).toBe(400);
      expect(parse(res)).toEqual({ error: 'invalid_request' });
      expect(mockGetSecret).not.toHaveBeenCalled();
      expect(mockCreate).not.toHaveBeenCalled();
      const logged = JSON.parse(String(warnSpy.mock.calls.at(-1)?.[0]));
      expect(logged).toMatchObject({ level: 'warn', msg: 'checkout.unknown_gift_tier', giftTier: 15 });
    });

    it('returns 400 invalid_request for a tier missing from a partial GIFT_COUPONS', async () => {
      vi.stubEnv('GIFT_COUPONS', '10:monkey-gift-10');
      const res = await post(JSON.stringify({ ...validBody, giftTier: 20 }));
      expect(res.statusCode).toBe(400);
      expect(mockCreate).not.toHaveBeenCalled();
    });

    it.each<[string, unknown]>([
      ['a string', '15'],
      ['another number', 25],
      ['null', null],
    ])('returns 400 invalid_request for %s', async (_label, giftTier) => {
      const res = await post(JSON.stringify({ ...validBody, giftTier }));
      expect(res.statusCode).toBe(400);
      expect(parse(res)).toEqual({ error: 'invalid_request' });
      expect(mockCreate).not.toHaveBeenCalled();
    });
  });

  describe('return URL per origin', () => {
    const DEMO = 'https://monkey-demo.vercel.app';
    const postFrom = (origin: string | undefined) =>
      handler(
        makeEvent('POST', {
          body: JSON.stringify(validBody),
          headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) },
        }),
      );
    const urls = () => {
      const p = mockCreate.mock.calls.at(-1)?.[0];
      return { success: p.success_url, cancel: p.cancel_url };
    };

    beforeEach(() => vi.stubEnv('ALLOWED_ORIGINS', `http://localhost:5173,${DEMO}`));

    it('sends the user back to an allow-listed origin', async () => {
      await postFrom(DEMO);
      expect(urls()).toEqual({
        success: `${DEMO}/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel: `${DEMO}/paywall`,
      });
    });

    it('falls back to WEB_URL for an unknown origin (no open redirect)', async () => {
      await postFrom('https://evil.example');
      expect(urls().success).toBe('http://localhost:5173/success?session_id={CHECKOUT_SESSION_ID}');
    });

    it('falls back to WEB_URL without an Origin header (server-to-server)', async () => {
      await postFrom(undefined);
      expect(urls().cancel).toBe('http://localhost:5173/paywall');
    });

    it('ignores the Origin header when ALLOWED_ORIGINS is unset', async () => {
      vi.stubEnv('ALLOWED_ORIGINS', '');
      await postFrom(DEMO);
      expect(urls().cancel).toBe('http://localhost:5173/paywall');
    });
  });

  it('accepts a base64-encoded body', async () => {
    const body = Buffer.from(JSON.stringify(validBody), 'utf8').toString('base64');
    const res = await post(body, true);
    expect(res.statusCode).toBe(200);
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('creates the Stripe client once per cold start', async () => {
    await post(JSON.stringify(validBody));
    await post(JSON.stringify(validBody));
    expect(mockGetSecret).toHaveBeenCalledTimes(1);
    expect(stripeCtor).toHaveBeenCalledTimes(1);
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('returns 500 internal when Stripe throws, without leaking details', async () => {
    mockCreate.mockRejectedValue(
      Object.assign(new Error('No such price: price_month_123'), {
        type: 'StripeInvalidRequestError',
        code: 'resource_missing',
        statusCode: 400,
        requestId: 'req_stripe_1',
      }),
    );
    const res = await post(JSON.stringify(validBody));

    expect(res.statusCode).toBe(500);
    expect(parse(res)).toEqual({ error: 'internal' });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const logged = JSON.parse(String(errorSpy.mock.calls[0]?.[0]));
    expect(logged).toMatchObject({
      level: 'error',
      msg: 'checkout.create_session_failed',
      errorType: 'StripeInvalidRequestError',
      errorCode: 'resource_missing',
      stripeRequestId: 'req_stripe_1',
    });
    expect(JSON.stringify(logged)).not.toContain('sk_test_fake');
  });

  it('returns 500 internal and retries the secret next time when SSM fails', async () => {
    mockGetSecret.mockRejectedValueOnce(new Error('AccessDenied'));
    const first = await post(JSON.stringify(validBody));
    expect(first.statusCode).toBe(500);

    const second = await post(JSON.stringify(validBody));
    expect(second.statusCode).toBe(200);
    expect(mockGetSecret).toHaveBeenCalledTimes(2);
  });

  it('returns 500 internal when Stripe returns a session without url', async () => {
    mockCreate.mockResolvedValue({ id: 'cs_test_2', url: null });
    const res = await post(JSON.stringify(validBody));
    expect(res.statusCode).toBe(500);
    expect(parse(res)).toEqual({ error: 'internal' });
  });

  it.each(['STRIPE_SECRET_PARAM', 'ALLOWED_PRICE_IDS', 'WEB_URL'])(
    'returns 500 internal and logs when %s is missing',
    async (name) => {
      vi.stubEnv(name, '');
      const res = await post(JSON.stringify(validBody));
      expect(res.statusCode).toBe(500);
      expect(parse(res)).toEqual({ error: 'internal' });
      const logged = JSON.parse(String(errorSpy.mock.calls[0]?.[0]));
      expect(logged).toMatchObject({ msg: 'checkout.config_missing', missing: [name] });
      expect(mockCreate).not.toHaveBeenCalled();
    },
  );
});
