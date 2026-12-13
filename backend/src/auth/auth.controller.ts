import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import {
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  REFRESH_TTL_MS,
} from './auth.constants.js';
import { AuthService, type Session } from './auth.service.js';
import type { AuthResponse, AuthUser, UserDto } from './auth.types.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import { AuthResponseDto, UserResponse } from './dto/auth-response.dto.js';
import { LoginDto } from './dto/login.dto.js';

// Browsers accept Secure cookies on http://localhost, so this is the same in dev.
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: REFRESH_COOKIE_PATH,
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @ApiOperation({
    summary: 'Log in',
    description:
      'Checks email and password and returns a 15-minute access token. The 7-day refresh token is set as an httpOnly cookie. Wrong credentials give 401. An inactive user gives 403 "Account disabled".',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
  @ApiUnauthorizedResponse({
    description: 'Wrong email or password',
  })
  @ApiForbiddenResponse({
    description: 'The user is inactive ("Account disabled")',
  })
  @HttpCode(200)
  @ApiOkResponse({
    type: AuthResponseDto,
    description: 'Also sets the refresh_token cookie',
  })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.withCookie(res, await this.auth.login(dto.email, dto.password));
  }

  @Public()
  @Post('refresh')
  @ApiOperation({
    summary: 'Get a new access token',
    description:
      'Reads the refresh cookie, returns a new access token and replaces the cookie with a new refresh token (rotation: the old one stops working). 401 if the cookie is missing, expired or already used.',
  })
  @HttpCode(200)
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiUnauthorizedResponse({
    description:
      'The refresh cookie is missing, expired or already used. The cookie is cleared',
  })
  @ApiOkResponse({
    type: AuthResponseDto,
    description: 'Rotates the refresh_token cookie',
  })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    try {
      return this.withCookie(res, await this.auth.refresh(this.cookie(req)));
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, cookieOptions);
      throw err;
    }
  }

  @Post('logout')
  @ApiOperation({
    summary: 'Log out',
    description: 'Revokes the refresh token and clears the cookie.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @HttpCode(204)
  @ApiNoContentResponse({
    description: 'Logged out. The refresh_token cookie is cleared',
  })
  @ApiBearerAuth()
  @ApiCookieAuth(REFRESH_COOKIE)
  async logout(
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(user.id, this.cookie(req));
    res.clearCookie(REFRESH_COOKIE, cookieOptions);
  }

  @Get('me')
  @ApiOperation({
    summary: 'Current user',
    description:
      'Returns the signed-in user: id, name, email, role, isActive and lineLinked.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBearerAuth()
  @ApiOkResponse({ type: UserResponse })
  me(@CurrentUser() user: AuthUser): Promise<UserDto> {
    return this.auth.me(user.id);
  }

  private cookie(req: Request): string | undefined {
    const value = (req.cookies as Record<string, unknown> | undefined)?.[
      REFRESH_COOKIE
    ];
    return typeof value === 'string' ? value : undefined;
  }

  private withCookie(
    res: Response,
    { refreshToken, ...body }: Session,
  ): AuthResponse {
    res.cookie(REFRESH_COOKIE, refreshToken, {
      ...cookieOptions,
      maxAge: REFRESH_TTL_MS,
    });
    return body;
  }
}
