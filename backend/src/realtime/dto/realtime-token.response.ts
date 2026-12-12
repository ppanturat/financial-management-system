import { ApiProperty } from '@nestjs/swagger';

/** GET /realtime/token response (docs/api.md, Realtime). */
export class RealtimeTokenResponse {
  @ApiProperty({ description: 'Supabase token for this user (HS256)' })
  token: string;

  @ApiProperty({
    description: 'When the token expires (ISO 8601). Fetch a new one before.',
    example: '2026-12-12T10:00:00.000Z',
  })
  expiresAt: string;
}
