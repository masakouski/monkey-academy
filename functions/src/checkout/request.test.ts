import { describe, expect, it } from 'vitest';
import {
  LIMITS,
  buildMetadata,
  buildSessionParams,
  parseAllowList,
  parseGiftCoupons,
  resolveReturnBase,
  truncate,
  validateRequest,
} from './request.js';

const ok = (body: unknown) => validateRequest(JSON.stringify(body));
const many = (n: number, v = 'x') => Array.from({ length: n }, () => v);

const EMAIL = 'jane.doe@example.com';
const UUID = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
/** Minimal valid body; spread and override per test. */
const base = { priceId: 'price_1', answers: {}, email: EMAIL, funnelUserId: UUID, marketingConsent: false };

describe('validateRequest', () => {
  it('accepts a valid request', () => {
    const body = { ...base, answers: { species: ['capuchin'], problems: ['a', 'b'], dailyTime: ['20plus'] } };
    expect(ok(body)).toEqual({ ok: true, value: body });
  });

  it('accepts empty answers', () => {
    expect(ok(base).ok).toBe(true);
  });

  it('ignores unknown extra fields', () => {
    expect(ok({ ...base, extra: 'x' })).toEqual({ ok: true, value: base });
  });

  it.each([
    ['empty body', ''],
    ['bad JSON', '{"priceId":'],
    ['JSON null', 'null'],
    ['JSON array', '[]'],
    ['JSON string', '"price_1"'],
  ])('rejects %s', (_label, raw) => {
    expect(validateRequest(raw)).toEqual({ ok: false, error: 'invalid_request' });
  });

  it.each<[string, unknown]>([
    ['missing priceId', { ...base, priceId: undefined }],
    ['non-string priceId', { ...base, priceId: 42 }],
    ['empty priceId', { ...base, priceId: '' }],
    ['too long priceId', { ...base, priceId: 'p'.repeat(LIMITS.maxPriceIdLength + 1) }],
    ['missing answers', { ...base, answers: undefined }],
    ['array answers', { ...base, answers: [] }],
    ['string answer value', { ...base, answers: { species: 'capuchin' } }],
    ['non-string item', { ...base, answers: { species: [1] } }],
    ['too many keys', { ...base, answers: Object.fromEntries(many(11).map((_, i) => [`q${i}`, []])) }],
    ['too many values', { ...base, answers: { problems: many(11) } }],
    ['too long value', { ...base, answers: { species: ['x'.repeat(65)] } }],
    ['too long key', { ...base, answers: { ['k'.repeat(65)]: [] } }],
  ])('rejects %s', (_label, body) => {
    expect(ok(body)).toEqual({ ok: false, error: 'invalid_request' });
  });

  it('accepts values exactly at the limits', () => {
    const answers = Object.fromEntries(
      many(LIMITS.maxAnswerKeys).map((_, i) => [`q${i}`, many(10, 'v'.repeat(64))]),
    );
    expect(ok({ ...base, answers }).ok).toBe(true);
  });

  describe('answer keys (question slugs)', () => {
    it.each(['species', 'dailyTime', 'q', 'a1', `a${'B'.repeat(31)}`])('accepts %j', (key) => {
      expect(ok({ ...base, answers: { [key]: ['x'] } }).ok).toBe(true);
    });

    it.each([
      ['order key', '1'],
      ['leading digit', '1species'],
      ['leading uppercase', 'Species'],
      ['dash', 'daily-time'],
      ['underscore', 'daily_time'],
      ['space', 'daily time'],
      ['empty', ''],
      ['33 chars', `a${'b'.repeat(32)}`],
      ['__proto__', '__proto__'],
    ])('rejects %s', (_label, key) => {
      // Build via JSON text so a `__proto__` key is a real own key.
      const raw = `{"priceId":"price_1","email":"${EMAIL}","funnelUserId":"${UUID}","marketingConsent":true,"answers":{${JSON.stringify(key)}:["x"]}}`;
      expect(validateRequest(raw)).toEqual({ ok: false, error: 'invalid_request' });
    });
  });

  describe('name (text answer)', () => {
    const base = { priceId: 'price_1', email: 'a@b.co', funnelUserId: '123e4567-e89b-42d3-a456-426614174000', marketingConsent: false };
    const run = (name: unknown) => validateRequest(JSON.stringify({ ...base, answers: { name } }));
    it('trims and accepts 1–20 chars', () => {
      const r = run(['  Banana  ']);
      expect(r.ok && r.value.answers.name).toEqual(['Banana']);
      expect(run(['x'.repeat(20)]).ok).toBe(true);
    });
    it('upper-cases the first letter only', () => {
      const name = (v: string) => { const r = run([v]); return r.ok && r.value.answers.name?.[0]; };
      expect(name(' banana')).toBe('Banana');
      expect(name('mcKenzie')).toBe('McKenzie');
      expect(name('élise')).toBe('Élise');
      expect(name('7up')).toBe('7up');
    });
    it.each([
      ['empty', ['']],
      ['blank', ['   ']],
      ['21 chars', ['x'.repeat(21)]],
      ['two values', ['A', 'B']],
      ['no value', []],
    ])('rejects %s', (_, name) => {
      expect(run(name).ok).toBe(false);
    });
  });

  describe('email', () => {
    it('trims surrounding whitespace', () => {
      const res = ok({ ...base, email: `  ${EMAIL}\n` });
      expect(res.ok && res.value.email).toBe(EMAIL);
    });

    it.each(['a@b.co', 'first.last+tag@sub.example.org', `${'a'.repeat(242)}@example.com`])(
      'accepts %j',
      (email) => {
        expect(ok({ ...base, email }).ok).toBe(true);
      },
    );

    it('accepts exactly 254 chars and rejects 255', () => {
      const at254 = `${'a'.repeat(254 - '@example.com'.length)}@example.com`;
      expect(at254).toHaveLength(254);
      expect(ok({ ...base, email: at254 }).ok).toBe(true);
      expect(ok({ ...base, email: `a${at254}` }).ok).toBe(false);
    });

    it.each<[string, unknown]>([
      ['missing', undefined],
      ['non-string', 42],
      ['null', null],
      ['empty', ''],
      ['whitespace only', '   '],
      ['no @', 'jane.example.com'],
      ['no domain dot', 'jane@example'],
      ['no local part', '@example.com'],
      ['two @', 'a@b@example.com'],
      ['inner space', 'jane doe@example.com'],
      ['trailing dot only tld', 'jane@example.'],
    ])('rejects %s', (_label, email) => {
      expect(ok({ ...base, email })).toEqual({ ok: false, error: 'invalid_request' });
    });
  });

  describe('funnelUserId', () => {
    it('accepts upper-case UUIDs', () => {
      expect(ok({ ...base, funnelUserId: UUID.toUpperCase() }).ok).toBe(true);
    });

    it.each<[string, unknown]>([
      ['missing', undefined],
      ['non-string', 123],
      ['empty', ''],
      ['not a uuid', 'user-1'],
      ['no dashes', UUID.replaceAll('-', '')],
      ['braces', `{${UUID}}`],
      ['non-hex', 'g'.repeat(8) + UUID.slice(8)],
      ['trailing garbage', `${UUID}x`],
    ])('rejects %s', (_label, funnelUserId) => {
      expect(ok({ ...base, funnelUserId })).toEqual({ ok: false, error: 'invalid_request' });
    });
  });

  describe('marketingConsent', () => {
    it.each([true, false])('accepts %j', (marketingConsent) => {
      expect(ok({ ...base, marketingConsent }).ok).toBe(true);
    });

    it.each<[string, unknown]>([
      ['missing', undefined],
      ['string "true"', 'true'],
      ['number 1', 1],
      ['null', null],
    ])('rejects %s', (_label, marketingConsent) => {
      expect(ok({ ...base, marketingConsent })).toEqual({ ok: false, error: 'invalid_request' });
    });
  });
});

describe('giftTier', () => {
  it('is optional: absent → no giftTier key in the value', () => {
    const res = ok(base);
    expect(res).toEqual({ ok: true, value: base });
    expect(res.ok && 'giftTier' in res.value).toBe(false);
  });

  it.each([10, 15, 20])('accepts %i', (giftTier) => {
    expect(ok({ ...base, giftTier })).toEqual({ ok: true, value: { ...base, giftTier } });
  });

  it.each<[string, unknown]>([
    ['string "15"', '15'],
    ['other number', 12],
    ['zero', 0],
    ['negative', -10],
    ['fraction', 15.5],
    ['100', 100],
    ['null', null],
    ['boolean', true],
    ['array', [15]],
    ['object', { tier: 15 }],
  ])('rejects %s', (_label, giftTier) => {
    expect(ok({ ...base, giftTier })).toEqual({ ok: false, error: 'invalid_request' });
  });
});

describe('parseGiftCoupons', () => {
  it('parses tier:coupon pairs, tolerating whitespace', () => {
    expect(parseGiftCoupons(' 10 : monkey-gift-10 ,15:monkey-gift-15,\n20:monkey-gift-20 ,,')).toEqual(
      new Map([
        [10, 'monkey-gift-10'],
        [15, 'monkey-gift-15'],
        [20, 'monkey-gift-20'],
      ]),
    );
  });

  it('is empty for undefined or an empty string', () => {
    expect(parseGiftCoupons(undefined).size).toBe(0);
    expect(parseGiftCoupons('').size).toBe(0);
  });

  it('ignores malformed entries', () => {
    expect(
      parseGiftCoupons('monkey-gift-10,12:c12,15:,:c,abc:c,1e1:c,010:c,20:a b,10:x:y,15:monkey-gift-15'),
    ).toEqual(new Map([[15, 'monkey-gift-15']]));
  });

  it('later duplicates win', () => {
    expect(parseGiftCoupons('10:a,10:b').get(10)).toBe('b');
  });
});

describe('parseAllowList', () => {
  it('splits, trims and drops empties', () => {
    expect([...parseAllowList(' price_a, price_b ,,')]).toEqual(['price_a', 'price_b']);
  });
  it('is empty for undefined', () => {
    expect(parseAllowList(undefined).size).toBe(0);
  });
});

describe('truncate', () => {
  it('keeps short strings', () => {
    expect(truncate('abc', 5)).toBe('abc');
  });
  it('cuts to max characters without splitting surrogate pairs', () => {
    expect(truncate('🐒🐒🐒', 2)).toBe('🐒🐒');
  });
});

describe('buildMetadata', () => {
  it('maps every contract slug to its metadata field, joining multi-selects', () => {
    expect(
      buildMetadata({
        answers: {
          species: ['marmoset'],
          sex: ['female'],
          name: ['Banana'],
          age: ['adult'],
          temperament: ['playful'],
          problems: ['biting', 'stealing'],
          goals: ['calm', 'tricks'],
          dailyTime: ['15'],
        },
        marketingConsent: true,
      }),
    ).toEqual({
      monkey: 'marmoset',
      sex: 'female',
      name: 'Banana',
      age: 'adult',
      temperament: 'playful',
      problems: 'biting,stealing',
      goals: 'calm,tricks',
      dailyTime: '15',
      consent: 'true',
    });
  });

  it('omits missing/empty answers, ignores unknown slugs, always sets consent', () => {
    expect(
      buildMetadata({
        answers: { species: ['chimpanzee'], problems: [], name: [''], favouriteTreats: ['nuts'] },
        marketingConsent: false,
      }),
    ).toEqual({ monkey: 'chimpanzee', consent: 'false' });
  });

  it('adds giftTier as a string only when present', () => {
    expect(buildMetadata({ answers: {}, marketingConsent: true, giftTier: 15 })).toEqual({
      consent: 'true',
      giftTier: '15',
    });
    expect(buildMetadata({ answers: {}, marketingConsent: true })).not.toHaveProperty('giftTier');
  });

  it('no longer reads order keys "1".."4"', () => {
    expect(buildMetadata({ answers: { '1': ['capuchin'], '4': ['calm'] }, marketingConsent: false })).toEqual({
      consent: 'false',
    });
  });

  it('truncates each value to 500 chars', () => {
    const meta = buildMetadata({ answers: { problems: many(10, 'p'.repeat(64)) }, marketingConsent: false }); // 649
    expect(meta.problems).toHaveLength(500);
  });
});

describe('buildSessionParams', () => {
  const req = {
    priceId: 'price_1',
    answers: { species: ['capuchin'], name: ['Banana'] },
    email: EMAIL,
    funnelUserId: UUID,
    marketingConsent: true,
  };

  it('builds subscription params and strips trailing slashes from WEB_URL', () => {
    expect(buildSessionParams(req, 'https://monkey.example//')).toEqual({
      mode: 'subscription',
      line_items: [{ price: 'price_1', quantity: 1 }],
      success_url: 'https://monkey.example/success?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://monkey.example/paywall',
      customer_email: EMAIL,
      client_reference_id: UUID,
      metadata: { monkey: 'capuchin', name: 'Banana', consent: 'true' },
    });
  });

  it('has no discounts without a coupon', () => {
    const params = buildSessionParams(req, 'https://monkey.example');
    expect(params).not.toHaveProperty('discounts');
    expect(params).not.toHaveProperty('allow_promotion_codes');
  });

  it('applies the resolved coupon as discounts and records the tier in metadata', () => {
    const params = buildSessionParams({ ...req, giftTier: 20 }, 'https://monkey.example', 'monkey-gift-20');
    expect(params.discounts).toEqual([{ coupon: 'monkey-gift-20' }]);
    expect(params.metadata).toEqual({ monkey: 'capuchin', name: 'Banana', consent: 'true', giftTier: '20' });
    // Stripe rejects allow_promotion_codes together with discounts.
    expect(params).not.toHaveProperty('allow_promotion_codes');
  });

  it('puts the email only in customer_email, never in metadata', () => {
    const params = buildSessionParams(req, 'https://monkey.example');
    expect(params.customer_email).toBe(EMAIL);
    expect(JSON.stringify(params.metadata)).not.toContain(EMAIL);
    const { customer_email: _omit, ...rest } = params;
    expect(JSON.stringify(rest)).not.toContain(EMAIL);
  });
});

describe('resolveReturnBase', () => {
  const allowed = new Set(['http://localhost:5173', 'https://demo.example/']);

  it('returns the origin when it is allow-listed, ignoring trailing slashes', () => {
    expect(resolveReturnBase('https://demo.example', allowed, 'https://fallback.example/')).toBe(
      'https://demo.example',
    );
  });

  it('needs an exact match: lookalike hosts, other schemes and ports fall back', () => {
    for (const origin of [
      'https://demo.example.evil.com',
      'http://demo.example',
      'http://localhost:5174',
      'null',
    ]) {
      expect(resolveReturnBase(origin, allowed, 'https://fallback.example/')).toBe('https://fallback.example');
    }
  });

  it('falls back when there is no origin', () => {
    expect(resolveReturnBase(undefined, allowed, 'https://fallback.example')).toBe('https://fallback.example');
  });
});

