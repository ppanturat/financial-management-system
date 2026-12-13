import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { UserResponse } from '../auth/dto/auth-response.dto.js';
import {
  CurrentUser,
  Roles,
  type AuthUser,
  type UserDto,
} from '../auth/index.js';
import type { Paged } from '../common/index.js';
// DTO classes are imported as values on purpose: Nest reads them at runtime to validate.
import {
  CreateUserDto,
  ListUsersQueryDto,
  UpdateUserDto,
  UserListResponse,
} from './dto/user.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Not an admin' })
@Roles('ADMIN')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({
    summary: 'List users',
    description: 'Admin only. Paged. search matches name or email.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
  @ApiOkResponse({ type: UserListResponse })
  list(@Query() query: ListUsersQueryDto): Promise<Paged<UserDto>> {
    return this.users.list(query);
  }

  @Post()
  @ApiOperation({
    summary: 'Create a user',
    description:
      'Admin only. Email is trimmed and lowercased (409 if taken). Password 8 to 72 characters, stored only as a bcrypt hash (one-way: it cannot be read back).',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiCreatedResponse({ type: UserResponse })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiConflictResponse({ description: 'Email is already in use' })
  create(
    @CurrentUser() actor: AuthUser,
    @Body() dto: CreateUserDto,
  ): Promise<UserDto> {
    return this.users.create(actor, dto);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a user',
    description:
      'Admin only. Change name, email, role, isActive or password. An Admin cannot deactivate themselves or change their own role (400). Deactivating, changing the role or changing the password signs the user out everywhere.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiOkResponse({ type: UserResponse })
  @ApiBadRequestResponse({
    description:
      'Invalid body, or an admin deactivating themselves or changing their own role',
  })
  @ApiNotFoundResponse({ description: 'User not found' })
  @ApiConflictResponse({ description: 'Email is already in use' })
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
  ): Promise<UserDto> {
    return this.users.update(actor, id, dto);
  }
}
