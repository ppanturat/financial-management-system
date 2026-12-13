import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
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
  @ApiOperation({
    summary: 'List the activity log',
    description:
      'Admin only. Newest first, paged. Filters: docType, docId, actorId, and from/to dates (calendar days in Thai time, UTC+7, D16). Every create, update, delete, submit, approve, reject, login and user change writes one row.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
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
