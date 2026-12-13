import { ApiProperty } from '@nestjs/swagger';
import { DocType } from '../../generated/prisma/client.js';

export class NotificationResponse {
  @ApiProperty({ example: '8b3f2c1e-5d4a-4c7e-9a1b-2c3d4e5f6a7b' }) id: string;
  @ApiProperty({ enum: ['SUBMITTED', 'APPROVED', 'REJECTED'] }) type: string;
  @ApiProperty({ enum: DocType }) docType: DocType;
  @ApiProperty({ example: '8b3f2c1e-5d4a-4c7e-9a1b-2c3d4e5f6a7b' })
  docId: string;
  @ApiProperty({ example: 'INV-20261212-0001 was approved' }) message: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-12-12T05:00:00.000Z',
  })
  readAt: string | null;
  @ApiProperty({ example: '2026-12-11T03:15:00.000Z' }) createdAt: string;
}

/** Response of GET /notifications. */
export class NotificationListResponse {
  @ApiProperty({ type: [NotificationResponse] }) data: NotificationResponse[];
  @ApiProperty({ example: 42 }) total: number;
  @ApiProperty({ example: 1 }) page: number;
  @ApiProperty({ example: 20 }) pageSize: number;
}

/** Response of PUT /notifications/read-all. */
export class ReadAllResponse {
  @ApiProperty({ example: 3 }) updated: number;
}
