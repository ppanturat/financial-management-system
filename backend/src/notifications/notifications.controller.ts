import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/index.js';
import type { Paged } from '../common/index.js';
// DTO classes are imported as values on purpose: Nest validates with them at runtime.
import { NotificationListQueryDto } from './dto/notification-list-query.dto.js';
import {
  NotificationListResponse,
  NotificationResponse,
  ReadAllResponse,
} from './dto/notification-response.dto.js';
import { NotificationInboxService } from './notification-inbox.service.js';

// Login required (global JwtAuthGuard). Everyone, Admin included, sees only their own.
@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly inbox: NotificationInboxService) {}

  @Get()
  @ApiOkResponse({
    type: NotificationListResponse,
    description: 'Newest first',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: NotificationListQueryDto,
  ): Promise<Paged<NotificationResponse>> {
    return this.inbox.list(user.id, query);
  }

  @Put('read-all')
  @ApiOkResponse({ type: ReadAllResponse })
  readAll(@CurrentUser() user: AuthUser): Promise<ReadAllResponse> {
    return this.inbox.markAllRead(user.id);
  }

  @Put(':id/read')
  @ApiOkResponse({ type: NotificationResponse })
  @ApiNotFoundResponse({ description: 'No such notification of yours' })
  read(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NotificationResponse> {
    return this.inbox.markRead(user.id, id);
  }
}
