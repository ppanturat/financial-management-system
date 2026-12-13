import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/index.js';
import { RealtimeTokenResponse } from './dto/realtime-token.response.js';
import { RealtimeService } from './realtime.service.js';

@ApiTags('realtime')
@ApiBearerAuth()
@Controller('realtime')
export class RealtimeController {
  constructor(private readonly realtime: RealtimeService) {}

  /** Any logged-in user: a 1-hour Supabase token for the private channels (D18). */
  @Get('token')
  @ApiOperation({
    summary: 'Get a live-updates token',
    description:
      'A Supabase token for this user, valid 1 hour. The frontend uses it to subscribe to the private channels user:<id> and admins (D18).',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiOkResponse({ type: RealtimeTokenResponse })
  @ApiServiceUnavailableResponse({
    description: 'SUPABASE_JWT_SECRET is not set',
  })
  token(@CurrentUser() user: AuthUser): Promise<RealtimeTokenResponse> {
    return this.realtime.issueToken(user);
  }
}
