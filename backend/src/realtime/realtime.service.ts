import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser } from '../auth/index.js';
import type { RealtimeTokenResponse } from './dto/realtime-token.response.js';
import {
  ADMINS_TOPIC,
  REALTIME_EVENT,
  userTopic,
  type RealtimeChange,
  type RealtimeTokenClaims,
} from './realtime.types.js';

/** Supabase token lifetime: 1 hour (docs/api.md, Realtime). */
export const REALTIME_TOKEN_TTL_SECONDS = 60 * 60;
/** Broadcast request timeout. */
export const BROADCAST_TIMEOUT_MS = 5_000;

@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);

  constructor(private readonly jwt: JwtService) {}

  /**
   * GET /realtime/token: a Supabase token (HS256, SUPABASE_JWT_SECRET) that
   * the RLS policy on realtime.messages reads. 503 if the secret is not set.
   */
  async issueToken(
    user: AuthUser,
    now: Date = new Date(),
  ): Promise<RealtimeTokenResponse> {
    const secret = process.env.SUPABASE_JWT_SECRET;
    if (!secret) {
      this.logger.error('SUPABASE_JWT_SECRET is not set');
      throw new ServiceUnavailableException('Realtime is not configured');
    }
    const iat = Math.floor(now.getTime() / 1000);
    const exp = iat + REALTIME_TOKEN_TTL_SECONDS;
    const claims: RealtimeTokenClaims = {
      sub: user.id,
      role: 'authenticated',
      aud: 'authenticated',
      app_role: user.role,
      iat,
      exp,
    };
    const token = await this.jwt.signAsync(claims, {
      secret,
      algorithm: 'HS256',
    });
    return { token, expiresAt: new Date(exp * 1000).toISOString() };
  }

  /**
   * Sends `changed` to user:<ownerId> and admins (private) through the
   * Supabase broadcast REST endpoint, in one request. Call it after commit.
   * Every failure is logged, never thrown (D11).
   */
  async broadcast(ownerId: string, change: RealtimeChange): Promise<void> {
    const baseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, '');
    const key = process.env.SUPABASE_SECRET_KEY;
    const label = `${change.docType} ${change.id} ${change.status}`;
    if (!baseUrl || !key) {
      this.logger.warn(
        `Realtime broadcast skipped (${label}): SUPABASE_URL or SUPABASE_SECRET_KEY is not set`,
      );
      return;
    }

    const headers: Record<string, string> = {
      apikey: key,
      'Content-Type': 'application/json',
    };
    // Legacy service_role keys are JWTs and go in Authorization too; sb_secret_ keys are not JWTs.
    if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

    const messages = [userTopic(ownerId), ADMINS_TOPIC].map((topic) => ({
      topic,
      event: REALTIME_EVENT,
      payload: change,
      private: true,
    }));

    try {
      const res = await fetch(`${baseUrl}/realtime/v1/api/broadcast`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ messages }),
        signal: AbortSignal.timeout(BROADCAST_TIMEOUT_MS),
      });
      if (!res.ok) {
        const detail = (await res.text().catch(() => '')).slice(0, 300);
        this.logger.error(
          `Realtime broadcast returned ${res.status} (${label}): ${detail}`,
        );
      }
    } catch (error: unknown) {
      this.logger.error(
        `Realtime broadcast failed (${label}): ${String(error)}`,
      );
    }
  }
}
