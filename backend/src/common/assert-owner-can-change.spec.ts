import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { AuthUser } from '../auth/index.js';
import type { DocStatus } from '../generated/prisma/client.js';
import { assertOwnerCanChange } from './assert-owner-can-change.js';

const OWNER = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';
const owner: AuthUser = { id: OWNER, role: 'USER' };
const other: AuthUser = { id: OTHER, role: 'USER' };
const admin: AuthUser = { id: OTHER, role: 'ADMIN' };

const doc = (status: DocStatus) => ({ createdById: OWNER, status });

describe('assertOwnerCanChange', () => {
  it.each<DocStatus>(['DRAFT', 'REJECTED'])(
    'lets the owner change a %s document',
    (status) => {
      expect(() => assertOwnerCanChange(doc(status), owner)).not.toThrow();
    },
  );

  it.each<DocStatus>(['SUBMITTED', 'APPROVED'])(
    'answers 409 to the owner for a %s document',
    (status) => {
      expect(() => assertOwnerCanChange(doc(status), owner)).toThrow(
        ConflictException,
      );
    },
  );

  it('answers 403 to another user', () => {
    expect(() => assertOwnerCanChange(doc('DRAFT'), other)).toThrow(
      ForbiddenException,
    );
  });

  it('answers 403 to an admin who is not the owner', () => {
    expect(() => assertOwnerCanChange(doc('DRAFT'), admin)).toThrow(
      ForbiddenException,
    );
  });

  it('lets an admin change their own document', () => {
    const own = { ...doc('DRAFT'), createdById: admin.id };
    expect(() => assertOwnerCanChange(own, admin)).not.toThrow();
  });

  it('checks ownership before status (403, not 409)', () => {
    expect(() => assertOwnerCanChange(doc('APPROVED'), other)).toThrow(
      ForbiddenException,
    );
  });
});
