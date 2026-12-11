import { Reflector } from '@nestjs/core';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ROLES_KEY } from '../auth/decorators/roles.decorator.js';
import {
  CreateUserDto,
  ListUsersQueryDto,
  UpdateUserDto,
} from './dto/user.dto.js';
import { UsersController } from './users.controller.js';

describe('UsersController roles', () => {
  it('the whole controller is admin only', () => {
    expect(new Reflector().get(ROLES_KEY, UsersController)).toEqual(['ADMIN']);
  });
});

// Same options as the global ValidationPipe.
const opts = { whitelist: true, forbidNonWhitelisted: true };
async function check<T extends object>(cls: new () => T, plain: object) {
  const dto = plainToInstance(cls, plain);
  const errors = await validate(dto, opts);
  return { dto, fields: errors.map((e) => e.property) };
}

describe('CreateUserDto', () => {
  const valid = {
    name: ' Somchai ',
    email: ' Somchai@Example.COM ',
    password: '12345678',
    role: 'USER',
  };

  it('accepts a valid body, trims the name and lowercases the email', async () => {
    const { dto, fields } = await check(CreateUserDto, valid);
    expect(fields).toEqual([]);
    expect(dto.name).toBe('Somchai');
    expect(dto.email).toBe('somchai@example.com');
  });

  it('rejects a short password, bad email, blank name and unknown role', async () => {
    const { fields } = await check(CreateUserDto, {
      name: '   ',
      email: 'not-an-email',
      password: '1234567',
      role: 'BOSS',
    });
    expect(fields.sort()).toEqual(['email', 'name', 'password', 'role']);
  });

  it('rejects extra fields such as passwordHash', async () => {
    const { fields } = await check(CreateUserDto, {
      ...valid,
      passwordHash: 'x',
    });
    expect(fields).toEqual(['passwordHash']);
  });
});

describe('UpdateUserDto', () => {
  it('accepts an empty body', async () => {
    expect((await check(UpdateUserDto, {})).fields).toEqual([]);
  });

  it('checks each field when given', async () => {
    const { fields } = await check(UpdateUserDto, {
      isActive: 'no',
      password: 'short',
      lineLinkCode: 'X',
    });
    expect(fields.sort()).toEqual(['isActive', 'lineLinkCode', 'password']);
  });
});

describe('ListUsersQueryDto', () => {
  it('takes page, pageSize and search but not status', async () => {
    const ok = await check(ListUsersQueryDto, {
      page: '2',
      pageSize: '10',
      search: 'som',
    });
    expect(ok.fields).toEqual([]);
    expect(ok.dto.page).toBe(2);
    expect(
      (await check(ListUsersQueryDto, { status: 'DRAFT' })).fields,
    ).toEqual(['status']);
  });
});
