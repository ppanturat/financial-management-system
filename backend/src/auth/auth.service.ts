import { createHash, randomBytes } from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ACCESS_TTL_SECONDS,
  BCRYPT_ROUNDS,
  jwtAccessSecret,
  REFRESH_TTL_MS,
} from './auth.constants.js';
import type {
  AccessTokenPayload,
  AuthResponse,
  UserDto,
} from './auth.types.js';

/** Login result plus the raw refresh token, which only the controller sees (it goes in the cookie). */
export type Session = AuthResponse & { refreshToken: string };

// Compared against when the email is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', BCRYPT_ROUNDS);

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    lineLinked: !!user.lineUserId,
  };
}

/** Refresh tokens are 32 random bytes; we store only the SHA-256 hash. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string): Promise<Session> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!user.isActive) {
      throw new ForbiddenException('Account disabled');
    }

    const refreshToken = await this.prisma.$transaction(async (tx) => {
      const token = await this.createRefreshToken(tx, user.id);
      await tx.activityLog.create({
        data: { actorId: user.id, action: 'LOGIN' },
      });
      return token;
    });

    return {
      accessToken: await this.signAccess(user),
      user: toUserDto(user),
      refreshToken,
    };
  }

  /** Rotates the refresh token: the old one is revoked and can never be used again. */
  async refresh(rawToken: string | undefined): Promise<Session> {
    if (!rawToken) throw new UnauthorizedException('No refresh token');
    const tokenHash = hashToken(rawToken);
    const now = new Date();

    const { user, refreshToken } = await this.prisma.$transaction(
      async (tx) => {
        const row = await tx.refreshToken.findFirst({
          where: { tokenHash },
          include: { user: true },
        });
        if (
          !row ||
          row.revokedAt ||
          row.expiresAt <= now ||
          !row.user.isActive
        ) {
          throw new UnauthorizedException('Invalid refresh token');
        }
        // Only one concurrent refresh can win; the other sees count 0.
        const { count } = await tx.refreshToken.updateMany({
          where: { id: row.id, revokedAt: null },
          data: { revokedAt: now },
        });
        if (count !== 1)
          throw new UnauthorizedException('Invalid refresh token');

        return {
          user: row.user,
          refreshToken: await this.createRefreshToken(tx, row.userId),
        };
      },
    );

    return {
      accessToken: await this.signAccess(user),
      user: toUserDto(user),
      refreshToken,
    };
  }

  async logout(userId: string, rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { userId, tokenHash: hashToken(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return toUserDto(user);
  }

  private signAccess(user: User): Promise<string> {
    const payload: AccessTokenPayload = { sub: user.id, role: user.role };
    return this.jwt.signAsync(payload, {
      secret: jwtAccessSecret(),
      algorithm: 'HS256',
      expiresIn: ACCESS_TTL_SECONDS,
    });
  }

  private async createRefreshToken(
    tx: Pick<PrismaService, 'refreshToken'>,
    userId: string,
  ): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await tx.refreshToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    return token;
  }
}
