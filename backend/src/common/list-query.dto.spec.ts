import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  DocListQueryDto,
  MAX_PAGE_SIZE,
  paged,
  pageParams,
} from './list-query.dto.js';

/** Same steps and options as the global ValidationPipe in main.ts. */
function parse(query: Record<string, unknown>) {
  const dto = plainToInstance(DocListQueryDto, query);
  const errors = validateSync(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, errors };
}

describe('DocListQueryDto', () => {
  it('accepts no query at all', () => {
    const { dto, errors } = parse({});
    expect(errors).toHaveLength(0);
    expect(pageParams(dto)).toEqual({
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    });
  });

  it('turns query strings into numbers', () => {
    const { dto, errors } = parse({ page: '3', pageSize: '50' });
    expect(errors).toHaveLength(0);
    expect(dto.page).toBe(3);
    expect(pageParams(dto)).toMatchObject({ skip: 100, take: 50 });
  });

  it('treats the empty values in docs/api.md as "not given"', () => {
    const { dto, errors } = parse({
      page: '1',
      pageSize: '20',
      status: '',
      search: '',
    });
    expect(errors).toHaveLength(0);
    expect(dto.status).toBeUndefined();
    expect(dto.search).toBeUndefined();
    expect(parse({ page: '', pageSize: '' }).errors).toHaveLength(0);
  });

  it('accepts a real status and rejects an unknown one', () => {
    expect(parse({ status: 'SUBMITTED' }).errors).toHaveLength(0);
    expect(parse({ status: 'DONE' }).errors).toHaveLength(1);
    expect(parse({ status: 'submitted' }).errors).toHaveLength(1);
  });

  it('rejects page and pageSize outside their limits or not whole numbers', () => {
    for (const bad of [
      { page: '0' },
      { page: '-1' },
      { page: 'abc' },
      { page: '1.5' },
      { pageSize: '0' },
      { pageSize: String(MAX_PAGE_SIZE + 1) },
      { pageSize: 'many' },
    ]) {
      expect(parse(bad).errors).toHaveLength(1);
    }
    expect(parse({ pageSize: String(MAX_PAGE_SIZE) }).errors).toHaveLength(0);
  });

  it('trims the search text and caps its length', () => {
    expect(parse({ search: '  INV-2026  ' }).dto.search).toBe('INV-2026');
    expect(parse({ search: 'x'.repeat(100) }).errors).toHaveLength(0);
    expect(parse({ search: 'x'.repeat(101) }).errors).toHaveLength(1);
  });

  it('rejects parameters it does not know (forbidNonWhitelisted)', () => {
    expect(parse({ sort: 'total' }).errors).toHaveLength(1);
  });
});

describe('paged', () => {
  it('builds the { data, total, page, pageSize } envelope', () => {
    expect(paged(['a', 'b'], 7, { page: 2, pageSize: 2 })).toEqual({
      data: ['a', 'b'],
      total: 7,
      page: 2,
      pageSize: 2,
    });
  });
});
