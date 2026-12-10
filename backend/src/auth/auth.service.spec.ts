import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createFakePrisma } from '../../test/fake-prisma.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService, hashToken } from './auth.service.js';

describe('AuthService', () => {
  let prisma: ReturnType<typeof createFakePrisma>;
  let jwt: JwtService;
  let service: AuthService;

  beforeEach(() => {
    process.env.JWT_ACCESS_SECRET = 'test-secret';
    prisma = createFakePrisma();
    prisma.addUser({
      email: 'user@example.com',
      password: 'pw123456',
      lineUserId: 'U1',
    });
    prisma.addUser({
      email: 'off@example.com',
      password: 'pw123456',
      isActive: false,
    });
    jwt = new JwtService({});
    service = new AuthService(prisma as unknown as PrismaService, jwt);
  });

  it('logs in, stores a hashed refresh token and writes a LOGIN log', async () => {
    const s = await service.login(' User@Example.com ', 'pw123456');
    expect(s.user).toMatchObject({
      email: 'user@example.com',
      role: 'USER',
      lineLinked: true,
    });
    expect(s.user).not.toHaveProperty('passwordHash');
    expect(prisma.tokens).toHaveLength(1);
    expect(prisma.tokens[0].tokenHash).toBe(hashToken(s.refreshToken));
    expect(prisma.tokens[0].tokenHash).not.toBe(s.refreshToken);
    expect(prisma.logs).toEqual([{ actorId: s.user.id, action: 'LOGIN' }]);

    const payload = await jwt.verifyAsync(s.accessToken, {
      secret: 'test-secret',
    });
    expect(payload).toMatchObject({ sub: s.user.id, role: 'USER' });
    expect(payload.exp - payload.iat).toBe(15 * 60);
  });

  it('rejects a wrong password or unknown email with 401', async () => {
    await expect(
      service.login('user@example.com', 'nope'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      service.login('ghost@example.com', 'pw123456'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.logs).toHaveLength(0);
  });

  it('rejects an inactive user with 403', async () => {
    await expect(
      service.login('off@example.com', 'pw123456'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.tokens).toHaveLength(0);
  });

  it('rotates the refresh token and refuses the old one', async () => {
    const first = await service.login('user@example.com', 'pw123456');
    const second = await service.refresh(first.refreshToken);
    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(prisma.tokens[0].revokedAt).toBeInstanceOf(Date);
    await expect(service.refresh(first.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(service.refresh(second.refreshToken)).resolves.toBeDefined();
  });

  it('refuses expired, missing and unknown refresh tokens', async () => {
    const s = await service.login('user@example.com', 'pw123456');
    prisma.tokens[0].expiresAt = new Date(Date.now() - 1000);
    await expect(service.refresh(s.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(service.refresh(undefined)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(service.refresh('random')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('refuses refresh once the user is deactivated', async () => {
    const s = await service.login('user@example.com', 'pw123456');
    prisma.users[0].isActive = false;
    await expect(service.refresh(s.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('logout revokes only that token', async () => {
    const s = await service.login('user@example.com', 'pw123456');
    await service.logout(s.user.id, s.refreshToken);
    await expect(service.refresh(s.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
