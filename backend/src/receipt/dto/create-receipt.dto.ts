import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { UpdateReceiptDto } from './update-receipt.dto.js';

/** Body of POST /receipt: the edit fields plus the APPROVED invoice it belongs to. */
export class CreateReceiptDto extends UpdateReceiptDto {
  @ApiProperty({ description: 'An APPROVED invoice you own (Admin: any)' })
  @IsUUID()
  invoiceId: string;
}
