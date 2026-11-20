import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeEvent } from '../test-utils.js';
import { handler } from './index.js';

describe('checkout handler', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('returns 405 on GET', async () => {
    const res = await handler(makeEvent('GET'));
    expect(res.statusCode).toBe(405);
    expect(res.headers?.allow).toBe('POST');
    expect(JSON.parse(res.body ?? '')).toEqual({ error: 'method_not_allowed' });
  });

  it('returns 200 { ok: true } on POST', async () => {
    const res = await handler(makeEvent('POST', { body: '{}' }));
    expect(res.statusCode).toBe(200);
    expect(res.headers?.['content-type']).toBe('application/json');
    expect(JSON.parse(res.body ?? '')).toEqual({ ok: true });
  });
});
