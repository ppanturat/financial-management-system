import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../auth/index.js';
import type { Paged } from '../common/index.js';
import { ActivityLogsService } from './activity-logs.service.js';
// DTO classes are imported as values on purpose: Nest reads them at runtime to validate.
import {
  ActivityLogListResponse,
  ActivityLogQueryDto,
  type ActivityLogResponse,
} from './dto/activity-log.dto.js';

@ApiTags('activity-logs')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Not an admin' })
@Roles('ADMIN')
@Controller('activity-logs')
export class ActivityLogsController {
  constructor(private readonly logs: ActivityLogsService) {}

  @Get()
  @ApiOkResponse({ type: ActivityLogListResponse })
  @ApiBadRequestResponse({
    description: 'Invalid query, or from is after to',
  })
  list(
    @Query() query: ActivityLogQueryDto,
  ): Promise<Paged<ActivityLogResponse>> {
    return this.logs.list(query);
  }
}
