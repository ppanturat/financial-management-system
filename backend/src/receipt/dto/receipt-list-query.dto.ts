import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsUUID } from 'class-validator';
import { DocListQueryDto } from '../../common/index.js';

/** GET /receipt: the shared list query plus `?invoiceId=` (the receipts of one invoice). */
export class ReceiptListQueryDto extends DocListQueryDto {
  @ApiPropertyOptional({ description: 'Only the receipts of this invoice' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsUUID()
  invoiceId?: string;
}
