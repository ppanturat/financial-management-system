import {
  Body,
  Controller,
  Delete,
  Headers,
  HttpCode,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiExcludeEndpoint,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, Public, type AuthUser } from '../auth/index.js';
import { LinkCodeResponseDto } from './dto/link-code.response.js';
import { verifyLineSignature } from './line-signature.js';
import { LineService } from './line.service.js';
import type { LineWebhookBody } from './line.types.js';

@ApiTags('line')
@Controller('line')
export class LineController {
  constructor(private readonly line: LineService) {}

  /** A 6-character code, valid 10 minutes, that the user sends to our LINE account (D13). */
  @Post('link-code')
  @ApiOperation({
    summary: 'Get a LINE link code',
    description:
      'Makes a 6-character code valid for 10 minutes. The user sends it to the LINE Official Account to link their account. A new code replaces the old one.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBearerAuth()
  @ApiCreatedResponse({ type: LinkCodeResponseDto })
  linkCode(@CurrentUser() user: AuthUser): Promise<LinkCodeResponseDto> {
    return this.line.createLinkCode(user.id);
  }

  @Delete('link')
  @ApiOperation({
    summary: 'Unlink LINE',
    description: 'Removes the saved LINE user id of the caller.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: 'LINE unlinked' })
  async unlink(@CurrentUser() user: AuthUser): Promise<void> {
    await this.line.unlink(user.id);
  }

  /** Called by LINE at the backend URL. 401 for a bad signature, otherwise always 200. */
  @Public()
  @Post('webhook')
  @HttpCode(200)
  @ApiExcludeEndpoint()
  async webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-line-signature') signature: string | undefined,
    @Body() body: LineWebhookBody,
  ): Promise<void> {
    if (
      !verifyLineSignature(
        req.rawBody,
        signature,
        process.env.LINE_CHANNEL_SECRET?.trim(),
      )
    ) {
      throw new UnauthorizedException('Invalid signature');
    }
    await this.line.handleWebhook(body);
  }
}
