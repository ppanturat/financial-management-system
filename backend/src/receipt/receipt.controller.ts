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
import { RejectDto, type Paged } from '../common/index.js';
import { CreateReceiptDto } from './dto/create-receipt.dto.js';
import { ReceiptListQueryDto } from './dto/receipt-list-query.dto.js';
import {
  ReceiptListItemResponse,
  ReceiptListResponse,
  ReceiptResponse,
} from './dto/receipt-response.dto.js';
import { UpdateReceiptDto } from './dto/update-receipt.dto.js';
import { ReceiptService } from './receipt.service.js';

// Every route needs a login by default (global JwtAuthGuard); no @Roles means any
// logged-in user, and the service decides what that user may see.
@ApiTags('receipt')
@ApiBearerAuth()
@Controller('receipt')
export class ReceiptController {
  constructor(private readonly receipts: ReceiptService) {}

  @Post()
  @ApiOperation({
    summary: 'Record a receipt',
    description:
      'Creates a DRAFT receipt on an APPROVED invoice. The amount plus the other receipts that are not REJECTED must not exceed the invoice total (409, D9). The receipt belongs to the invoice owner, also when an Admin records it (D25).',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
  @ApiCreatedResponse({
    type: ReceiptResponse,
    description:
      'Created as DRAFT for an APPROVED invoice; owned by the invoice owner; customer copied from the invoice',
  })
  @ApiNotFoundResponse({ description: 'No such invoice' })
  @ApiForbiddenResponse({ description: 'Not your invoice (Admin: any)' })
  @ApiConflictResponse({
    description:
      'Invoice not APPROVED, or the receipts of the invoice would exceed its total (D9, D15)',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateReceiptDto,
  ): Promise<ReceiptResponse> {
    return this.receipts.create(user, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List receipts',
    description:
      'A User gets their own receipts, an Admin gets all. Filters: status, search (number or customer), invoiceId, page, pageSize.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
  @ApiOkResponse({
    type: ReceiptListResponse,
    description: 'A User gets their own receipts, an Admin gets all',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ReceiptListQueryDto,
  ): Promise<Paged<ReceiptListItemResponse>> {
    return this.receipts.list(user, query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get one receipt',
    description:
      'A User gets 403 if it belongs to another user (Admins see all).',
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
  @ApiOkResponse({ type: ReceiptResponse })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReceiptResponse> {
    return this.receipts.get(user, id);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Edit a receipt',
    description:
      'Only the owner, only while DRAFT or REJECTED. The invoice and customer never change (invoiceId in the body is a 400). The cap is checked again.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
  @ApiOkResponse({
    type: ReceiptResponse,
    description:
      'Full update of the payment fields. Invoice, customer, status and reject reason are kept; a missing receiptDate keeps the stored one.',
  })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not the owner (admins included)' })
  @ApiConflictResponse({
    description:
      'Not DRAFT or REJECTED, or the receipts of the invoice would exceed its total (D9, D15)',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReceiptDto,
  ): Promise<ReceiptResponse> {
    return this.receipts.update(user, id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a receipt',
    description: 'Only the owner, only while DRAFT or REJECTED.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not the owner (admins included)' })
  @ApiConflictResponse({ description: 'Not DRAFT or REJECTED' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.receipts.remove(user, id);
  }

  @Put(':id/submit')
  @ApiOperation({
    summary: 'Submit a receipt',
    description: 'DRAFT or REJECTED -> SUBMITTED. Notifies every active admin.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiOkResponse({
    type: ReceiptResponse,
    description: 'DRAFT or REJECTED -> SUBMITTED; notifies all active admins',
  })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not the owner (admins included)' })
  @ApiConflictResponse({
    description:
      'Not DRAFT or REJECTED, or a resubmit would put the receipts of the invoice over its total (D15)',
  })
  submit(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReceiptResponse> {
    return this.receipts.submit(user, id);
  }

  @Put(':id/approve')
  @ApiOperation({
    summary: 'Approve a receipt',
    description:
      'Admin only. SUBMITTED -> APPROVED. The receipt is then locked. Notifies the owner.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @Roles('ADMIN')
  @ApiOkResponse({
    type: ReceiptResponse,
    description: 'SUBMITTED -> APPROVED; notifies the owner',
  })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not an admin' })
  @ApiConflictResponse({ description: 'Not SUBMITTED' })
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReceiptResponse> {
    return this.receipts.approve(user, id);
  }

  @Put(':id/reject')
  @ApiOperation({
    summary: 'Reject a receipt',
    description:
      'Admin only. SUBMITTED -> REJECTED with a required reason. Notifies the owner.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @Roles('ADMIN')
  @ApiOkResponse({
    type: ReceiptResponse,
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
  ): Promise<ReceiptResponse> {
    return this.receipts.reject(user, id, dto.reason);
  }
}
