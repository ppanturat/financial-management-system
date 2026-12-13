import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import {
  blankToUndefined,
  DocListQueryDto,
  IsDateOnly,
  UserRefWithEmailResponse,
} from '../../common/index.js';
import { DocType } from '../../generated/prisma/client.js';

/**
 * `?page=&pageSize=&docType=&docId=&actorId=&from=&to=` (docs/api.md, Activity logs).
 * Paging comes from the shared list query; `status` and `search` do not apply here.
 */
export class ActivityLogQueryDto extends PickType(DocListQueryDto, [
  'page',
  'pageSize',
] as const) {
  @ApiPropertyOptional({ enum: DocType })
  @IsOptional()
  @Transform(blankToUndefined)
  @IsEnum(DocType)
  docType?: DocType;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @Transform(blankToUndefined)
  @IsUUID()
  docId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Who did the action' })
  @IsOptional()
  @Transform(blankToUndefined)
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'First day to include, YYYY-MM-DD in Thai time (UTC+7, D16)',
  })
  @IsOptional()
  @Transform(blankToUndefined)
  @IsDateOnly()
  from?: string;

  @ApiPropertyOptional({
    example: '2026-12-12',
    description:
      'Last day to include, the whole day, YYYY-MM-DD in Thai time (UTC+7, D16)',
  })
  @IsOptional()
  @Transform(blankToUndefined)
  @IsDateOnly()
  to?: string;
}

export class ActivityLogResponse {
  @ApiProperty({ example: '8b3f2c1e-5d4a-4c7e-9a1b-2c3d4e5f6a7b' }) id: string;

  @ApiProperty({
    example: 'SUBMIT',
    description:
      'CREATE, UPDATE, DELETE, SUBMIT, APPROVE, REJECT, LOGIN, USER_CREATE, USER_UPDATE',
  })
  action: string;

  @ApiProperty({ enum: DocType, nullable: true, type: String })
  docType: DocType | null;

  @ApiProperty({
    nullable: true,
    type: String,
    example: '8b3f2c1e-5d4a-4c7e-9a1b-2c3d4e5f6a7b',
  })
  docId: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'Q-20261212-0001',
    description: 'Current number of the document; null if none or deleted',
  })
  docNumber: string | null;

  @ApiProperty({ type: UserRefWithEmailResponse })
  actor: UserRefWithEmailResponse;

  @ApiProperty({
    nullable: true,
    type: 'object',
    additionalProperties: true,
    example: { from: 'SUBMITTED', to: 'REJECTED', number: 'Q-20261212-0001' },
  })
  details: unknown;

  @ApiProperty({
    description: 'ISO time (UTC)',
    example: '2026-12-11T03:15:00.000Z',
  })
  createdAt: string;
}

export class ActivityLogListResponse {
  @ApiProperty({ type: [ActivityLogResponse] }) data: ActivityLogResponse[];
  @ApiProperty({ example: 42 }) total: number;
  @ApiProperty({ example: 1 }) page: number;
  @ApiProperty({ example: 20 }) pageSize: number;
}
