import { ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import {
  ownerChangeableWhere,
  statusChangedToConflict,
} from './document-write.js';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('stub', {
    code,
    clientVersion: 'test',
  });

describe('statusChangedToConflict', () => {
  it('turns "no row matched" (P2025) into a 409 that names the document', () => {
    const handler = statusChangedToConflict('invoice');
    expect(() => handler(prismaError('P2025'))).toThrow(ConflictException);
    expect(() => handler(prismaError('P2025'))).toThrow(
      'The invoice changed status meanwhile',
    );
  });

  it('uses the label it is given, so receipts can reuse it', () => {
    expect(() =>
      statusChangedToConflict('receipt')(prismaError('P2025')),
    ).toThrow('The receipt changed status meanwhile');
  });

  it('lets any other Prisma error through, the same object', () => {
    const other = prismaError('P2002');
    let caught: unknown;
    try {
      statusChangedToConflict('invoice')(other);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBe(other);
  });

  it('lets a plain error through, the same object', () => {
    const plain = new Error('boom');
    let caught: unknown;
    try {
      statusChangedToConflict('invoice')(plain);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBe(plain);
  });

  it('works as a .catch handler: a success passes untouched, a P2025 becomes a 409', async () => {
    const handler = statusChangedToConflict('invoice');
    await expect(Promise.resolve(5).catch(handler)).resolves.toBe(5);
    await expect(
      Promise.reject(prismaError('P2025')).catch(handler),
    ).rejects.toThrow(ConflictException);
  });
});

describe('ownerChangeableWhere', () => {
  it('lists exactly DRAFT and REJECTED', () => {
    expect(ownerChangeableWhere).toEqual({
      status: { in: ['DRAFT', 'REJECTED'] },
    });
  });
});
