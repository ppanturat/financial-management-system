import { ApiProperty } from '@nestjs/swagger';
import { UserRefResponse } from '../../common/index.js';
import { DocType } from '../../generated/prisma/client.js';

/** Number of documents in each status. */
export class StatusCountsResponse {
  @ApiProperty({ example: 2 }) DRAFT: number;
  @ApiProperty({ example: 1 }) SUBMITTED: number;
  @ApiProperty({ example: 5 }) APPROVED: number;
  @ApiProperty({ example: 0 }) REJECTED: number;
}

export class DashboardCountsResponse {
  @ApiProperty({ type: StatusCountsResponse }) quotation: StatusCountsResponse;
  @ApiProperty({ type: StatusCountsResponse }) invoice: StatusCountsResponse;
  @ApiProperty({ type: StatusCountsResponse }) receipt: StatusCountsResponse;
}

/** Approved sales in one Bangkok month. */
export class DashboardMonthResponse {
  @ApiProperty({ example: '2026-12' }) month: string;
  @ApiProperty({
    example: '10700.00',
    description: 'Sum of APPROVED invoice totals by issueDate',
  })
  invoiced: string;
  @ApiProperty({
    example: '2000.00',
    description: 'Sum of APPROVED receipt amounts by paymentDate',
  })
  received: string;
}

export class DashboardWaitingResponse {
  @ApiProperty({ enum: DocType }) docType: DocType;
  @ApiProperty({
    format: 'uuid',
    example: '8b3f2c1e-5d4a-4c7e-9a1b-2c3d4e5f6a7b',
  })
  id: string;
  @ApiProperty({ example: 'INV-20261212-0001' }) number: string;
  @ApiProperty({ type: UserRefResponse }) owner: UserRefResponse;
  @ApiProperty({
    example: '4280.00',
    description: 'Total; the amount for a receipt',
  })
  total: string;
  @ApiProperty({ example: '2026-12-12T03:00:00.000Z' }) submittedAt: string;
}

/** GET /dashboard (docs/api.md, Dashboard). */
export class DashboardResponse {
  @ApiProperty({ type: DashboardCountsResponse })
  counts: DashboardCountsResponse;

  @ApiProperty({
    description:
      'SUBMITTED documents: everyone’s for an admin, the user’s own otherwise',
  })
  pendingApprovals: number;

  @ApiProperty({ type: DashboardMonthResponse })
  thisMonth: DashboardMonthResponse;

  @ApiProperty({
    example: '2280.00',
    description:
      'Unpaid balance: sum over APPROVED invoices of total minus their APPROVED receipts, each never below 0',
  })
  unpaidBalance: string;

  @ApiProperty({
    type: DashboardMonthResponse,
    isArray: true,
    description: 'The last 6 months in Thai time (UTC+7), oldest first',
  })
  monthly: DashboardMonthResponse[];

  @ApiProperty({
    type: DashboardWaitingResponse,
    isArray: true,
    nullable: true,
    description:
      'Admin: the 5 oldest SUBMITTED documents, oldest first. Null for a USER.',
  })
  waitingForApproval: DashboardWaitingResponse[] | null;
}
