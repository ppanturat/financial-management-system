import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DocStatus } from '../generated/prisma/client.js';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** `?status=&search=` (empty values, as in docs/api.md) means "not given", not an error. */
export const blankToUndefined = ({ value }: { value: unknown }): unknown => {
  const text = typeof value === 'string' ? value.trim() : value;
  return text === '' ? undefined : text;
};

/**
 * Blank means "not given"; otherwise a number (`'abc'` becomes NaN, which `@IsInt` rejects).
 * Done here, not with `@Type(() => Number)`: that runs first and would turn `''` into 0.
 */
const blankOrNumber = ({ value }: { value: unknown }): unknown => {
  const text = blankToUndefined({ value });
  return typeof text === 'string' ? Number(text) : text;
};

/** Query string for every document list: `?page=1&pageSize=20&status=&search=` (docs/api.md). */
export class DocListQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Transform(blankOrNumber)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page?: number;

  @ApiPropertyOptional({
    default: DEFAULT_PAGE_SIZE,
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
  })
  @IsOptional()
  @Transform(blankOrNumber)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize?: number;

  @ApiPropertyOptional({ enum: DocStatus })
  @IsOptional()
  @Transform(blankToUndefined)
  @IsEnum(DocStatus)
  status?: DocStatus;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(blankToUndefined)
  @IsString()
  @MaxLength(100)
  search?: string;
}

/** `{ data, total, page, pageSize }` from docs/api.md. */
export type Paged<T> = {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
};

/** Defaults filled in, plus the `skip`/`take` Prisma wants. */
export function pageParams(query: Pick<DocListQueryDto, 'page' | 'pageSize'>) {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function paged<T>(
  data: T[],
  total: number,
  params: { page: number; pageSize: number },
): Paged<T> {
  return { data, total, page: params.page, pageSize: params.pageSize };
}
