import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { BCRYPT_ROUNDS } from '../auth/auth.constants.js';
import { toUserDto } from '../auth/auth.service.js';
import type { AuthUser, UserDto } from '../auth/index.js';
import { paged, pageParams, type Paged } from '../common/index.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreateUserDto,
  ListUsersQueryDto,
  UpdateUserDto,
} from './dto/user.dto.js';

/** Field names written to USER_UPDATE details. Values are never logged. */
export type UserField = 'name' | 'email' | 'role' | 'isActive' | 'password';

const EMAIL_TAKEN = 'Email is already in use';

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
  );
}

export function buildUserWhere(search?: string): Prisma.UserWhereInput {
  const text = search?.trim();
  if (!text) return {};
  return {
    OR: [
      { name: { contains: text, mode: 'insensitive' } },
      { email: { contains: text, mode: 'insensitive' } },
    ],
  };
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListUsersQueryDto): Promise<Paged<UserDto>> {
    const params = pageParams(query);
    const where = buildUserWhere(query.search);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return paged(rows.map(toUserDto), total, params);
  }

  async create(actor: AuthUser, dto: CreateUserDto): Promise<UserDto> {
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const taken = await tx.user.findUnique({ where: { email } });
        if (taken) throw new ConflictException(EMAIL_TAKEN);

        const created = await tx.user.create({
          data: { name: dto.name.trim(), email, passwordHash, role: dto.role },
        });
        await tx.activityLog.create({
          data: {
            actorId: actor.id,
            action: 'USER_CREATE',
            details: { userId: created.id, email, role: created.role },
          },
        });
        return created;
      });
      return toUserDto(user);
    } catch (err) {
      // Two requests with the same email at once: the unique index decides.
      if (isUniqueViolation(err)) throw new ConflictException(EMAIL_TAKEN);
      throw err;
    }
  }

  async update(
    actor: AuthUser,
    id: string,
    dto: UpdateUserDto,
  ): Promise<UserDto> {
    const email = dto.email?.trim().toLowerCase();
    const passwordHash =
      dto.password !== undefined
        ? await bcrypt.hash(dto.password, BCRYPT_ROUNDS)
        : undefined;

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const stored = await tx.user.findUnique({ where: { id } });
        if (!stored) throw new NotFoundException('User not found');

        // Nobody locks themselves out.
        if (id === actor.id) {
          if (dto.isActive === false) {
            throw new BadRequestException('You cannot deactivate yourself');
          }
          if (dto.role !== undefined && dto.role !== stored.role) {
            throw new BadRequestException('You cannot change your own role');
          }
        }

        const data: Prisma.UserUpdateInput = {};
        const changed: UserField[] = [];
        const name = dto.name?.trim();
        if (name !== undefined && name !== stored.name) {
          data.name = name;
          changed.push('name');
        }
        if (email !== undefined && email !== stored.email) {
          const taken = await tx.user.findUnique({ where: { email } });
          if (taken && taken.id !== id) {
            throw new ConflictException(EMAIL_TAKEN);
          }
          data.email = email;
          changed.push('email');
        }
        if (dto.role !== undefined && dto.role !== stored.role) {
          data.role = dto.role;
          changed.push('role');
        }
        if (dto.isActive !== undefined && dto.isActive !== stored.isActive) {
          data.isActive = dto.isActive;
          changed.push('isActive');
        }
        if (passwordHash !== undefined) {
          data.passwordHash = passwordHash;
          changed.push('password');
        }

        if (changed.length === 0) return stored;

        const updated = await tx.user.update({ where: { id }, data });

        // These end every session of the user: they must log in again to get a
        // token with the new state. A new role would otherwise survive in refreshed tokens.
        const deactivated = stored.isActive && dto.isActive === false;
        if (
          deactivated ||
          passwordHash !== undefined ||
          changed.includes('role')
        ) {
          await tx.refreshToken.updateMany({
            where: { userId: id, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }

        await tx.activityLog.create({
          data: {
            actorId: actor.id,
            action: 'USER_UPDATE',
            details: { userId: id, changed },
          },
        });
        return updated;
      });
      return toUserDto(user);
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException(EMAIL_TAKEN);
      throw err;
    }
  }
}
