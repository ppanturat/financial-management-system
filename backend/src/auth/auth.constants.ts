/** Name of the refresh token cookie (D12). */
export const REFRESH_COOKIE = 'refresh_token';
/** The path the browser sees. The /api rewrite strips /api, but the cookie must match the browser path. */
export const REFRESH_COOKIE_PATH = '/api/auth';
export const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const ACCESS_TTL_SECONDS = 15 * 60;
export const BCRYPT_ROUNDS = 12;

export function jwtAccessSecret(): string {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) throw new Error('JWT_ACCESS_SECRET is not set');
  return secret;
}
