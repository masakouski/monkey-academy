import { describe, expect, it } from 'vitest';
import {
  LIMITS,
  buildMetadata,
  buildSessionParams,
  parseAllowList,
  resolveReturnBase,
  truncate,
  validateRequest,
} from './request.js';

const ok = (body: unknown) => validateRequest(JSON.stringify(body));
const many = (n: number, v = 'x') => Array.from({ length: n }, () => v);

describe('validateRequest', () => {
  it('accepts a valid request', () => {
    const body = { priceId: 'price_1', answers: { '1': ['capuchin'], '3': ['a', 'b'] } };
    expect(ok(body)).toEqual({ ok: true, value: body });
  });

  it('accepts empty answers', () => {
    expect(ok({ priceId: 'price_1', answers: {} }).ok).toBe(true);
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
    ['missing priceId', { answers: {} }],
    ['non-string priceId', { priceId: 42, answers: {} }],
    ['empty priceId', { priceId: '', answers: {} }],
    ['too long priceId', { priceId: 'p'.repeat(LIMITS.maxPriceIdLength + 1), answers: {} }],
    ['missing answers', { priceId: 'price_1' }],
    ['array answers', { priceId: 'price_1', answers: [] }],
    ['string answer value', { priceId: 'price_1', answers: { '1': 'capuchin' } }],
    ['non-string item', { priceId: 'price_1', answers: { '1': [1] } }],
    ['too many keys', { priceId: 'price_1', answers: Object.fromEntries(many(11).map((_, i) => [String(i), []])) }],
    ['too many values', { priceId: 'price_1', answers: { '3': many(11) } }],
    ['too long value', { priceId: 'price_1', answers: { '1': ['x'.repeat(65)] } }],
    ['too long key', { priceId: 'price_1', answers: { ['k'.repeat(65)]: [] } }],
  ])('rejects %s', (_label, body) => {
    expect(ok(body)).toEqual({ ok: false, error: 'invalid_request' });
  });

  it('accepts values exactly at the limits', () => {
    const answers = Object.fromEntries(
      many(LIMITS.maxAnswerKeys).map((_, i) => [String(i), many(10, 'v'.repeat(64))]),
    );
    expect(ok({ priceId: 'price_1', answers }).ok).toBe(true);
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
  it('maps answer keys 1..4 to contract fields, joining multi-selects', () => {
    expect(
      buildMetadata({ '1': ['marmoset'], '2': ['adult'], '3': ['biting', 'stealing'], '4': ['calm'] }),
    ).toEqual({ monkey: 'marmoset', age: 'adult', problems: 'biting,stealing', goals: 'calm' });
  });

  it('omits missing/empty answers and ignores unknown keys', () => {
    expect(buildMetadata({ '1': ['chimpanzee'], '3': [], '9': ['x'] })).toEqual({ monkey: 'chimpanzee' });
  });

  it('truncates each value to 500 chars', () => {
    const meta = buildMetadata({ '3': many(10, 'p'.repeat(64)) }); // 10*64 + 9 commas = 649
    expect(meta.problems).toHaveLength(500);
  });
});

describe('buildSessionParams', () => {
  it('builds subscription params and strips trailing slashes from WEB_URL', () => {
    const params = buildSessionParams(
      { priceId: 'price_1', answers: { '1': ['capuchin'] } },
      'https://monkey.example//',
    );
    expect(params).toEqual({
      mode: 'subscription',
      line_items: [{ price: 'price_1', quantity: 1 }],
      success_url: 'https://monkey.example/success?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://monkey.example/paywall',
      metadata: { monkey: 'capuchin' },
    });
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

