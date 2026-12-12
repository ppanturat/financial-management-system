import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { buildActivityLogWhere } from './activity-logs.filter.js';
import { ActivityLogQueryDto } from './dto/activity-log.dto.js';

const DOC_ID = '00000000-0000-4000-8000-000000000010';
const ACTOR_ID = '00000000-0000-4000-8000-000000000001';

/** Same steps and options as the global ValidationPipe in main.ts. */
function parse(query: Record<string, unknown>) {
  const dto = plainToInstance(ActivityLogQueryDto, query);
  const errors = validateSync(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, errors: errors.map((e) => e.property) };
}

describe('buildActivityLogWhere', () => {
  it('no filters means every row', () => {
    expect(buildActivityLogWhere({})).toEqual({});
  });

  it('filters on doc type, doc id and actor', () => {
    expect(
      buildActivityLogWhere({
        docType: 'INVOICE',
        docId: DOC_ID,
        actorId: ACTOR_ID,
      }),
    ).toEqual({ docType: 'INVOICE', docId: DOC_ID, actorId: ACTOR_ID });
  });

  it('from starts at Bangkok midnight; to includes its whole Bangkok day', () => {
    expect(
      buildActivityLogWhere({ from: '2026-12-01', to: '2026-12-12' }),
    ).toEqual({
      createdAt: {
        gte: new Date('2026-11-30T17:00:00.000Z'),
        lt: new Date('2026-12-12T17:00:00.000Z'),
      },
    });
  });

  it('allows only one end of the range', () => {
    expect(buildActivityLogWhere({ from: '2026-12-12' })).toEqual({
      createdAt: { gte: new Date('2026-12-11T17:00:00.000Z') },
    });
    expect(buildActivityLogWhere({ to: '2026-12-12' })).toEqual({
      createdAt: { lt: new Date('2026-12-12T17:00:00.000Z') },
    });
  });

  it('one day: from and to the same day', () => {
    expect(
      buildActivityLogWhere({ from: '2026-12-12', to: '2026-12-12' }),
    ).toEqual({
      createdAt: {
        gte: new Date('2026-12-11T17:00:00.000Z'),
        lt: new Date('2026-12-12T17:00:00.000Z'),
      },
    });
  });

  it('400 when from is after to', () => {
    expect(() =>
      buildActivityLogWhere({ from: '2026-12-13', to: '2026-12-12' }),
    ).toThrow(BadRequestException);
  });
});

describe('ActivityLogQueryDto', () => {
  it('treats empty values as "not given"', () => {
    const { dto, errors } = parse({
      docType: '',
      docId: '',
      actorId: '',
      from: '',
      to: ' ',
      page: '',
    });
    expect(errors).toEqual([]);
    expect(buildActivityLogWhere(dto)).toEqual({});
  });

  it('accepts a full query', () => {
    const { dto, errors } = parse({
      docType: 'QUOTATION',
      docId: DOC_ID,
      actorId: ACTOR_ID,
      from: '2026-12-01',
      to: '2026-12-12',
      page: '2',
      pageSize: '50',
    });
    expect(errors).toEqual([]);
    expect(dto.page).toBe(2);
    expect(dto.pageSize).toBe(50);
  });

  it('rejects bad values', () => {
    const { errors } = parse({
      docType: 'ORDER',
      docId: 'abc',
      actorId: '123',
      from: '2026-02-30',
      to: '12/12/2026',
    });
    expect(errors.sort()).toEqual(
      ['actorId', 'docId', 'docType', 'from', 'to'].sort(),
    );
  });

  it('rejects status and search, which other lists accept', () => {
    const { errors } = parse({ status: 'DRAFT', search: 'x' });
    expect(errors.sort()).toEqual(['search', 'status']);
  });
});
