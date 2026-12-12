import { createHmac, timingSafeEqual } from 'node:crypto';

/** LINE webhook signature: base64 HMAC-SHA256 of the raw body with the channel secret. */
export function verifyLineSignature(
  rawBody: Buffer | undefined,
  signature: string | undefined,
  secret: string | undefined,
): boolean {
  if (!rawBody || !signature || !secret) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const given = Buffer.from(signature, 'base64');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
