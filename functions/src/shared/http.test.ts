import { describe, expect, it } from 'vitest';
import { json, readBody } from './http.js';

describe('readBody', () => {
  it('returns plain body as-is', () => {
    expect(readBody({ body: '{"a":1}', isBase64Encoded: false })).toBe('{"a":1}');
  });

  it('base64-decodes when isBase64Encoded', () => {
    const raw = '{"a":"ü"}';
    const body = Buffer.from(raw, 'utf8').toString('base64');
    expect(readBody({ body, isBase64Encoded: true })).toBe(raw);
  });

  it('returns empty string for missing body', () => {
    expect(readBody({ body: undefined, isBase64Encoded: false })).toBe('');
  });
});

describe('json', () => {
  it('serialises body and sets content-type', () => {
    expect(json(400, { error: 'invalid_request' })).toEqual({
      statusCode: 400,
      headers: { 'content-type': 'application/json' },
      body: '{"error":"invalid_request"}',
    });
  });
});
