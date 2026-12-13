import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser, Roles, type AuthUser } from '../auth/index.js';
// DTO classes are imported as values (not `import type`) on purpose: Nest reads them at
// runtime to validate the request, and a type-only import silently turns validation off.
import { DocListQueryDto, RejectDto, type Paged } from '../common/index.js';
import {
  CreateQuotationDto,
  UpdateQuotationDto,
} from './dto/create-quotation.dto.js';
import {
  QuotationListItemResponse,
  QuotationListResponse,
  QuotationResponse,
} from './dto/quotation-response.dto.js';
import { QuotationService } from './quotation.service.js';

// Every route needs a login by default (global JwtAuthGuard); no @Roles means any
// logged-in user, and the service decides what that user may see or change.
@ApiTags('quotation')
@ApiBearerAuth()
@Controller('quotation')
export class QuotationController {
  constructor(private readonly quotations: QuotationService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a quotation',
    description:
      'Creates a DRAFT quotation with its items. The number (Q-YYYYMMDD-####), VAT and totals are made by the backend; a total in the body is refused (400). The subtotal must be above 0, but one free line is fine (D27).',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
  @ApiCreatedResponse({
    type: QuotationResponse,
    description: 'Created as DRAFT',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateQuotationDto,
  ): Promise<QuotationResponse> {
    return this.quotations.create(user, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List quotations',
    description:
      'A User gets their own quotations, an Admin gets all. Filters: status, search (number or customer), page, pageSize.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
  @ApiOkResponse({
    type: QuotationListResponse,
    description: 'A User gets their own quotations, an Admin gets all',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: DocListQueryDto,
  ): Promise<Paged<QuotationListItemResponse>> {
    return this.quotations.list(user, query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get one quotation',
    description:
      'With items, invoicedSubtotal and remainingSubtotal (what is left to invoice, D22). A User gets 403 if it belongs to another user (Admins see all).',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiForbiddenResponse({
    description: 'A User asked for a document of another user',
  })
  @ApiNotFoundResponse({
    description: 'Not found, or not visible to this user',
  })
  @ApiOkResponse({ type: QuotationResponse })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<QuotationResponse> {
    return this.quotations.get(user, id);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Edit a quotation',
    description:
      'Full update: items are replaced and totals recalculated. Only the owner, and only while DRAFT or REJECTED. Admins who are not the owner get 403.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
  @ApiOkResponse({
    type: QuotationResponse,
    description:
      'Full update, items replaced. Status and reject reason are kept; a missing issueDate keeps the stored one.',
  })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not the owner (admins included)' })
  @ApiConflictResponse({ description: 'Not DRAFT or REJECTED' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateQuotationDto,
  ): Promise<QuotationResponse> {
    return this.quotations.update(user, id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a quotation',
    description:
      'Only the owner, only while DRAFT or REJECTED. The items are deleted with it.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Deleted with its items' })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not the owner (admins included)' })
  @ApiConflictResponse({ description: 'Not DRAFT or REJECTED' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.quotations.remove(user, id);
  }

  @Put(':id/submit')
  @ApiOperation({
    summary: 'Submit a quotation',
    description: 'DRAFT or REJECTED -> SUBMITTED. Notifies every active admin.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiOkResponse({
    type: QuotationResponse,
    description: 'DRAFT or REJECTED -> SUBMITTED; notifies all active admins',
  })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not the owner (admins included)' })
  @ApiConflictResponse({ description: 'Not DRAFT or REJECTED' })
  submit(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<QuotationResponse> {
    return this.quotations.submit(user, id);
  }

  @Put(':id/approve')
  @ApiOperation({
    summary: 'Approve a quotation',
    description:
      'Admin only. SUBMITTED -> APPROVED. The quotation is then locked and invoices can be made from it. Notifies the owner.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @Roles('ADMIN')
  @ApiOkResponse({
    type: QuotationResponse,
    description:
      'SUBMITTED -> APPROVED; an admin may approve their own (D8); notifies the owner',
  })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not an admin' })
  @ApiConflictResponse({ description: 'Not SUBMITTED' })
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<QuotationResponse> {
    return this.quotations.approve(user, id);
  }

  @Put(':id/reject')
  @ApiOperation({
    summary: 'Reject a quotation',
    description:
      'Admin only. SUBMITTED -> REJECTED with a required reason. Notifies the owner.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @Roles('ADMIN')
  @ApiOkResponse({
    type: QuotationResponse,
    description: 'SUBMITTED -> REJECTED with a reason; notifies the owner',
  })
  @ApiBadRequestResponse({ description: 'Missing or empty reason' })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not an admin' })
  @ApiConflictResponse({ description: 'Not SUBMITTED' })
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectDto,
  ): Promise<QuotationResponse> {
    return this.quotations.reject(user, id, dto.reason);
  }
}
