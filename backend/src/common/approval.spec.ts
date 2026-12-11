import { ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { DocStatus } from '../generated/prisma/client.js';
import {
  assertTransition,
  canTransition,
  conditionalTransition,
  runAfterCommit,
  transitionData,
  TRANSITIONS,
  type ApprovalAction,
} from './approval.js';
import { RejectDto } from './reject.dto.js';

const waitUntil = vi.hoisted(() => vi.fn());
vi.mock('@vercel/functions', () => ({ waitUntil }));

const STATUSES: DocStatus[] = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'];
const ACTIONS: ApprovalAction[] = ['SUBMIT', 'APPROVE', 'REJECT'];
const NOW = new Date('2026-12-11T05:00:00.000Z');

describe('TRANSITIONS', () => {
  it('has the moves of D7', () => {
    expect(TRANSITIONS).toEqual({
      SUBMIT: { from: ['DRAFT', 'REJECTED'], to: 'SUBMITTED' },
      APPROVE: { from: ['SUBMITTED'], to: 'APPROVED' },
      REJECT: { from: ['SUBMITTED'], to: 'REJECTED' },
    });
  });

  const allowed: Record<ApprovalAction, DocStatus[]> = {
    SUBMIT: ['DRAFT', 'REJECTED'],
    APPROVE: ['SUBMITTED'],
    REJECT: ['SUBMITTED'],
  };
  for (const action of ACTIONS) {
    for (const status of STATUSES) {
      const ok = allowed[action].includes(status);
      it(`${action} from ${status} is ${ok ? 'allowed' : '409'}`, () => {
        expect(canTransition(action, status)).toBe(ok);
        if (ok) expect(() => assertTransition(action, status)).not.toThrow();
        else
          expect(() => assertTransition(action, status)).toThrow(
            ConflictException,
          );
      });
    }
  }

  it('never leaves APPROVED', () => {
    for (const action of ACTIONS) {
      expect(canTransition(action, 'APPROVED')).toBe(false);
    }
  });
});

describe('transitionData', () => {
  it('SUBMIT stamps submittedAt and clears the previous rejection', () => {
    expect(transitionData('SUBMIT', 'u1', NOW)).toEqual({
      status: 'SUBMITTED',
      submittedAt: NOW,
      rejectedById: null,
      rejectedAt: null,
      rejectReason: null,
    });
  });

  it('APPROVE records who and when', () => {
    expect(transitionData('APPROVE', 'a1', NOW)).toEqual({
      status: 'APPROVED',
      approvedById: 'a1',
      approvedAt: NOW,
    });
  });

  it('REJECT records who, when and why', () => {
    expect(transitionData('REJECT', 'a1', NOW, 'Wrong price')).toEqual({
      status: 'REJECTED',
      rejectedById: 'a1',
      rejectedAt: NOW,
      rejectReason: 'Wrong price',
    });
  });
});

describe('conditionalTransition', () => {
  it('updates only while the row is in an allowed from status', async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const data = transitionData('SUBMIT', 'u1', NOW);
    await conditionalTransition({ updateMany }, 'doc-1', 'SUBMIT', data);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'doc-1', status: { in: ['DRAFT', 'REJECTED'] } },
      data,
    });
  });

  it('answers 409 when no row changed (someone else won)', async () => {
    const updateMany = vi.fn(async () => ({ count: 0 }));
    await expect(
      conditionalTransition(
        { updateMany },
        'doc-1',
        'APPROVE',
        transitionData('APPROVE', 'a1', NOW),
      ),
    ).rejects.toThrow(ConflictException);
  });
});

describe('runAfterCommit', () => {
  beforeEach(() => waitUntil.mockClear());

  it('passes the work to waitUntil and runs it', async () => {
    const after = vi.fn(async () => {});
    const logger = { error: vi.fn() };
    runAfterCommit(after, logger, 'x');
    expect(waitUntil).toHaveBeenCalledTimes(1);
    await waitUntil.mock.calls[0][0];
    expect(after).toHaveBeenCalledTimes(1);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('only logs a failure (async or sync), never rejects', async () => {
    const logger = { error: vi.fn() };
    runAfterCommit(
      async () => Promise.reject(new Error('LINE down')),
      logger,
      'a',
    );
    runAfterCommit(
      () => {
        throw new Error('boom');
      },
      logger,
      'b',
    );
    await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined();
    await expect(waitUntil.mock.calls[1][0]).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledTimes(2);
  });
});

describe('RejectDto', () => {
  const parse = (body: Record<string, unknown>) => {
    const dto = plainToInstance(RejectDto, body);
    return {
      dto,
      errors: validateSync(dto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    };
  };

  it('accepts a reason and trims it', () => {
    const { dto, errors } = parse({ reason: '  Wrong price  ' });
    expect(errors).toHaveLength(0);
    expect(dto.reason).toBe('Wrong price');
  });

  it('accepts a long reason (no cap)', () => {
    expect(parse({ reason: 'x'.repeat(5000) }).errors).toHaveLength(0);
  });

  it.each([{}, { reason: '' }, { reason: '   ' }, { reason: 5 }])(
    'rejects %j',
    (body) => {
      expect(parse(body).errors.length).toBeGreaterThan(0);
    },
  );

  it('rejects unknown fields', () => {
    expect(parse({ reason: 'x', extra: 1 }).errors.length).toBeGreaterThan(0);
  });
});
