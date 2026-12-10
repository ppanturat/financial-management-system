import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { RolesGuard } from './roles.guard.js';

function ctx(req: Record<string, unknown>, meta: Record<string, unknown> = {}) {
  const handler = () => undefined;
  for (const [k, v] of Object.entries(meta))
    Reflect.defineMetadata(k, v, handler);
  return {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({});
  const guard = new JwtAuthGuard(new Reflector(), jwt);
  beforeEach(() => (process.env.JWT_ACCESS_SECRET = 'test-secret'));

  it('allows @Public() routes without a token', async () => {
    await expect(
      guard.canActivate(ctx({ headers: {} }, { [IS_PUBLIC_KEY]: true })),
    ).resolves.toBe(true);
  });

  it('rejects a missing or bad token with 401', async () => {
    await expect(
      guard.canActivate(ctx({ headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      guard.canActivate(ctx({ headers: { authorization: 'Bearer junk' } })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    const forged = await jwt.signAsync(
      { sub: 'x', role: 'ADMIN' },
      { secret: 'other' },
    );
    await expect(
      guard.canActivate(
        ctx({ headers: { authorization: `Bearer ${forged}` } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('sets req.user from a valid token', async () => {
    const token = await jwt.signAsync(
      { sub: 'u1', role: 'ADMIN' },
      { secret: 'test-secret' },
    );
    const req: Record<string, unknown> = {
      headers: { authorization: `Bearer ${token}` },
    };
    await expect(guard.canActivate(ctx(req))).resolves.toBe(true);
    expect(req.user).toEqual({ id: 'u1', role: 'ADMIN' });
  });
});

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('allows any logged-in user when no @Roles()', () => {
    expect(guard.canActivate(ctx({ user: { id: 'u', role: 'USER' } }))).toBe(
      true,
    );
  });

  it('checks @Roles()', () => {
    const meta = { [ROLES_KEY]: ['ADMIN'] };
    expect(
      guard.canActivate(ctx({ user: { id: 'u', role: 'USER' } }, meta)),
    ).toBe(false);
    expect(
      guard.canActivate(ctx({ user: { id: 'u', role: 'ADMIN' } }, meta)),
    ).toBe(true);
  });
});
