import { ApiProperty } from '@nestjs/swagger';
import type { LinkCodeResponse } from '../line.types.js';

/** POST /line/link-code response (docs/api.md, LINE). */
export class LinkCodeResponseDto implements LinkCodeResponse {
  @ApiProperty({
    description: 'Send this to the LINE account',
    example: 'K7Q2MX',
  })
  code: string;

  @ApiProperty({
    description:
      'When the code stops working (ISO 8601), 10 minutes after it is made',
    example: '2026-12-12T10:10:00.000Z',
  })
  expiresAt: string;

  @ApiProperty({
    description: 'Add-friend link of the LINE account (LINE_ADD_FRIEND_URL)',
  })
  addFriendUrl: string;
}
