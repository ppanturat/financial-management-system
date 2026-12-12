import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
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
  @ApiOkResponse({ type: DashboardResponse })
  get(@CurrentUser() user: AuthUser): Promise<DashboardResponse> {
    return this.dashboard.get(user);
  }
}
