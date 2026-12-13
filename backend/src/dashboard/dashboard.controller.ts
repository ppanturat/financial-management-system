import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../auth/index.js';
import { DashboardService } from './dashboard.service.js';
// Imported as a value on purpose: Swagger reads the class at runtime.
import { DashboardResponse } from './dto/dashboard.response.js';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** Any logged-in user. Admin: all documents; USER: their own (docs/api.md, Dashboard). */
  @Get()
  @ApiOperation({
    summary: 'Dashboard summary',
    description:
      'Read-only summary for the home page: documents per status, approvals waiting, invoiced and received this month and for the last 6 months (Thai time), the unpaid balance of approved invoices and, for an Admin only, the 5 oldest documents waiting for approval (null for a User). An Admin sees every document, a User only their own.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiOkResponse({ type: DashboardResponse })
  get(@CurrentUser() user: AuthUser): Promise<DashboardResponse> {
    return this.dashboard.get(user);
  }
}
