import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type { AuthUser } from '../auth/index.js';
import { Prisma, type User } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { buildUserWhere, UsersService } from './users.service.js';

const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const USER_ID = '00000000-0000-4000-8000-000000000002';
const admin: AuthUser = { id: ADMIN_ID, role: 'ADMIN' };

const row = (patch: Partial<User> = {}): User => ({
  id: USER_ID,
  name: 'Somchai',
  email: 'somchai@example.com',
  passwordHash: 'stored-hash',
  role: 'USER',
  isActive: true,
  lineUserId: null,
  lineLinkCode: 'SECRET1',
  lineLinkExpiresAt: new Date('2026-12-11T00:00:00Z'),
  createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-01T00:00:00Z'),
  ...patch,
});

function setup() {
  const db = {
    user: {
      count: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    refreshToken: { updateMany: vi.fn() },
    activityLog: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation((arg: unknown) =>
    typeof arg === 'function'
      ? (arg as (tx: typeof db) => unknown)(db)
      : Promise.all(arg as Promise<unknown>[]),
  );
  const service = new UsersService(db as unknown as PrismaService);
  return { db, service };
}

const p2002 = () =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint', {
    code: 'P2002',
    clientVersion: 'test',
  });

const PUBLIC_KEYS = ['email', 'id', 'isActive', 'lineLinked', 'name', 'role'];

describe('buildUserWhere', () => {
  it('searches name or email, case-insensitive', () => {
    expect(buildUserWhere(' som ')).toEqual({
      OR: [
        { name: { contains: 'som', mode: 'insensitive' } },
        { email: { contains: 'som', mode: 'insensitive' } },
      ],
    });
  });

  it('no search means no filter', () => {
    expect(buildUserWhere(undefined)).toEqual({});
    expect(buildUserWhere('  ')).toEqual({});
  });
});

describe('UsersService.list', () => {
  it('returns the paged shape without secret fields', async () => {
    const { db, service } = setup();
    db.user.count.mockResolvedValue(21);
    db.user.findMany.mockResolvedValue([row()]);

    const result = await service.list({ page: 2, pageSize: 10, search: 'x' });

    expect(db.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 10, take: 10 }),
    );
    expect(result.total).toBe(21);
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(10);
    expect(Object.keys(result.data[0]).sort()).toEqual(PUBLIC_KEYS);
  });

  it('defaults to page 1 and pageSize 20', async () => {
    const { db, service } = setup();
    db.user.count.mockResolvedValue(0);
    db.user.findMany.mockResolvedValue([]);
    const result = await service.list({});
    expect(result).toEqual({ data: [], total: 0, page: 1, pageSize: 20 });
  });
});

describe('UsersService.create', () => {
  const dto = {
    name: 'Somchai',
    email: 'Somchai@Example.com',
    password: 'password123',
    role: 'USER' as const,
  };

  it('lowercases the email, hashes the password and logs USER_CREATE', async () => {
    const { db, service } = setup();
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockImplementation(({ data }: { data: Partial<User> }) =>
      Promise.resolve(row(data)),
    );

    const user = await service.create(admin, dto);

    const data = db.user.create.mock.calls[0][0].data;
    expect(data.email).toBe('somchai@example.com');
    expect(data.passwordHash).not.toBe(dto.password);
    expect(await bcrypt.compare(dto.password, data.passwordHash)).toBe(true);
    expect(db.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: ADMIN_ID,
        action: 'USER_CREATE',
        details: {
          userId: USER_ID,
          email: 'somchai@example.com',
          role: 'USER',
        },
      },
    });
    expect(Object.keys(user).sort()).toEqual(PUBLIC_KEYS);
  });

  it('409 when the email is taken', async () => {
    const { db, service } = setup();
    db.user.findUnique.mockResolvedValue(row());
    await expect(service.create(admin, dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(db.user.create).not.toHaveBeenCalled();
  });

  it('409 when a concurrent create wins the unique index', async () => {
    const { db, service } = setup();
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockRejectedValue(p2002());
    await expect(service.create(admin, dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});

describe('UsersService.update', () => {
  function withStored(stored: User) {
    const ctx = setup();
    ctx.db.user.findUnique.mockImplementation(
      ({ where }: { where: { id?: string; email?: string } }) =>
        Promise.resolve(
          where.id === stored.id || where.email === stored.email
            ? stored
            : null,
        ),
    );
    ctx.db.user.update.mockImplementation(({ data }: { data: Partial<User> }) =>
      Promise.resolve({ ...stored, ...data }),
    );
    return ctx;
  }

  it('404 when the user does not exist', async () => {
    const { db, service } = setup();
    db.user.findUnique.mockResolvedValue(null);
    await expect(
      service.update(admin, USER_ID, { name: 'X' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('400 when an admin deactivates themselves', async () => {
    const { db, service } = withStored(row({ id: ADMIN_ID, role: 'ADMIN' }));
    await expect(
      service.update(admin, ADMIN_ID, { isActive: false }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it('400 when an admin changes their own role', async () => {
    const { service } = withStored(row({ id: ADMIN_ID, role: 'ADMIN' }));
    await expect(
      service.update(admin, ADMIN_ID, { role: 'USER' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lets an admin send their own unchanged role and edit their name', async () => {
    const { db, service } = withStored(row({ id: ADMIN_ID, role: 'ADMIN' }));
    const user = await service.update(admin, ADMIN_ID, {
      role: 'ADMIN',
      isActive: true,
      name: 'New Name',
    });
    expect(user.name).toBe('New Name');
    expect(db.activityLog.create.mock.calls[0][0].data.details).toEqual({
      userId: ADMIN_ID,
      changed: ['name'],
    });
  });

  it('409 when the new email belongs to someone else', async () => {
    const { db, service } = withStored(row());
    db.user.findUnique.mockImplementation(
      ({ where }: { where: { id?: string; email?: string } }) =>
        Promise.resolve(
          where.id ? row() : row({ id: 'other', email: 'taken@example.com' }),
        ),
    );
    await expect(
      service.update(admin, USER_ID, { email: 'Taken@Example.com' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('409 when a concurrent update wins the unique index', async () => {
    const { db, service } = withStored(row());
    db.user.update.mockRejectedValue(p2002());
    await expect(
      service.update(admin, USER_ID, { email: 'new@example.com' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('deactivating revokes all refresh tokens and logs the field names', async () => {
    const { db, service } = withStored(row());
    const user = await service.update(admin, USER_ID, {
      isActive: false,
      role: 'ADMIN',
      email: 'NEW@example.com',
    });

    expect(user.isActive).toBe(false);
    expect(db.user.update.mock.calls[0][0].data).toEqual({
      email: 'new@example.com',
      role: 'ADMIN',
      isActive: false,
    });
    expect(db.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(db.activityLog.create).toHaveBeenCalledWith({
      data: {
        actorId: ADMIN_ID,
        action: 'USER_UPDATE',
        details: { userId: USER_ID, changed: ['email', 'role', 'isActive'] },
      },
    });
    expect(Object.keys(user).sort()).toEqual(PUBLIC_KEYS);
  });

  it('a password change revokes tokens and logs "password" but never its value', async () => {
    const { db, service } = withStored(row());
    await service.update(admin, USER_ID, { password: 'new-password-1' });

    const data = db.user.update.mock.calls[0][0].data;
    expect(await bcrypt.compare('new-password-1', data.passwordHash)).toBe(
      true,
    );
    expect(db.refreshToken.updateMany).toHaveBeenCalled();
    const log = JSON.stringify(db.activityLog.create.mock.calls[0][0]);
    expect(log).toContain('"changed":["password"]');
    expect(log).not.toContain('new-password-1');
    expect(log).not.toContain(data.passwordHash);
  });

  it('a role change revokes all refresh tokens', async () => {
    const { db, service } = withStored(row({ role: 'ADMIN' }));
    await service.update(admin, USER_ID, { role: 'USER' });
    expect(db.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('sending the same role does not revoke tokens', async () => {
    const { db, service } = withStored(row());
    await service.update(admin, USER_ID, { name: 'Other', role: 'USER' });
    expect(db.refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it('other changes do not revoke tokens', async () => {
    const { db, service } = withStored(row());
    await service.update(admin, USER_ID, {
      name: 'Other',
      email: 'other@example.com',
    });
    expect(db.refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it('reactivating does not revoke tokens', async () => {
    const { db, service } = withStored(row({ isActive: false }));
    await service.update(admin, USER_ID, { isActive: true });
    expect(db.refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it('no real change: no write and no log', async () => {
    const { db, service } = withStored(row());
    const user = await service.update(admin, USER_ID, {
      name: 'Somchai',
      email: 'SOMCHAI@example.com',
      isActive: true,
    });
    expect(user.name).toBe('Somchai');
    expect(db.user.update).not.toHaveBeenCalled();
    expect(db.activityLog.create).not.toHaveBeenCalled();
  });
});
