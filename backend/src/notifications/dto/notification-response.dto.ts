import { ApiProperty } from '@nestjs/swagger';
import { DocType } from '../../generated/prisma/client.js';

export class NotificationResponse {
  @ApiProperty() id: string;
  @ApiProperty({ enum: ['SUBMITTED', 'APPROVED', 'REJECTED'] }) type: string;
  @ApiProperty({ enum: DocType }) docType: DocType;
  @ApiProperty() docId: string;
  @ApiProperty({ example: 'INV-20261212-0001 was approved' }) message: string;
  @ApiProperty({ type: String, nullable: true }) readAt: string | null;
  @ApiProperty() createdAt: string;
}

/** Response of GET /notifications. */
export class NotificationListResponse {
  @ApiProperty({ type: [NotificationResponse] }) data: NotificationResponse[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() pageSize: number;
}

/** Response of PUT /notifications/read-all. */
export class ReadAllResponse {
  @ApiProperty() updated: number;
}
