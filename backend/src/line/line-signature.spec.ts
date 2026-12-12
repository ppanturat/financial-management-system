import { createHmac } from 'node:crypto';
import { verifyLineSignature } from './line-signature.js';

const secret = 'channel-secret';
const body = Buffer.from('{"events":[]}');
const sign = (b: Buffer, s = secret) =>
  createHmac('sha256', s).update(b).digest('base64');

describe('verifyLineSignature', () => {
  it('accepts the HMAC-SHA256 of the raw body', () => {
    expect(verifyLineSignature(body, sign(body), secret)).toBe(true);
  });

  it('rejects a signature made with another secret', () => {
    expect(verifyLineSignature(body, sign(body, 'other'), secret)).toBe(false);
  });

  it('rejects a changed body', () => {
    expect(
      verifyLineSignature(Buffer.from('{"events":[1]}'), sign(body), secret),
    ).toBe(false);
  });

  it.each([
    ['no signature', body, undefined, secret],
    ['no body', undefined, sign(body), secret],
    ['no secret', body, sign(body), undefined],
    ['garbage', body, 'abc', secret],
  ])('rejects %s', (_name, b, s, k) => {
    expect(verifyLineSignature(b, s, k)).toBe(false);
  });
});
