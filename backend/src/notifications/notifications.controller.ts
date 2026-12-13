import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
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
  @ApiOperation({
    summary: 'List my notifications',
    description:
      'Newest first, paged. unread=true lists unread only. To get just the unread count, call ?unread=true&pageSize=1 and read total. Everyone, Admins included, sees only their own.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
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
  @ApiOperation({
    summary: 'Mark all notifications as read',
    description: 'Returns { updated } with the number of rows changed.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiOkResponse({ type: ReadAllResponse })
  readAll(@CurrentUser() user: AuthUser): Promise<ReadAllResponse> {
    return this.inbox.markAllRead(user.id);
  }

  @Put(':id/read')
  @ApiOperation({
    summary: 'Mark one notification as read',
    description:
      "A second call keeps the first readAt. Someone else's notification is 404.",
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiOkResponse({ type: NotificationResponse })
  @ApiNotFoundResponse({ description: 'No such notification of yours' })
  read(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NotificationResponse> {
    return this.inbox.markRead(user.id, id);
  }
}
