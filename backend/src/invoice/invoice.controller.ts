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
  ApiBody,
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
import { CreateInvoiceDto } from './dto/create-invoice.dto.js';
import { FromQuotationDto } from './dto/from-quotation.dto.js';
import {
  InvoiceListItemResponse,
  InvoiceListResponse,
  InvoiceResponse,
} from './dto/invoice-response.dto.js';
import { UpdateInvoiceDto } from './dto/update-invoice.dto.js';
import { InvoiceService } from './invoice.service.js';

// Every route needs a login by default (global JwtAuthGuard); no @Roles means any
// logged-in user, and the service decides what that user may see.
@ApiTags('invoice')
@ApiBearerAuth()
@Controller('invoice')
export class InvoiceController {
  constructor(private readonly invoices: InvoiceService) {}

  @Post()
  @ApiOperation({
    summary: 'Create an invoice',
    description:
      'Creates a DRAFT invoice with its items. The number (INV-YYYYMMDD-####) and all totals are made by the backend; a total in the body is refused (400). The invoice belongs to the caller.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
  @ApiCreatedResponse({
    type: InvoiceResponse,
    description: 'Created as DRAFT',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateInvoiceDto,
  ): Promise<InvoiceResponse> {
    return this.invoices.create(user, dto);
  }

  @Post('from-quotation/:quotationId')
  @ApiOperation({
    summary: 'Create an invoice from an approved quotation',
    description:
      'Copies the customer and items of an APPROVED quotation. Optional body { percent } (above 0, at most 100, default 100) takes that share of every line (D22). 409 if the quotation is not APPROVED or the invoices that are not REJECTED would add up to more than its subtotal.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
  @ApiForbiddenResponse({
    description: 'The quotation belongs to another user',
  })
  @ApiNotFoundResponse({ description: 'Quotation not found' })
  @ApiConflictResponse({
    description:
      'The quotation is not APPROVED, or its invoices that are not REJECTED would add up to more than its subtotal (D22)',
  })
  @ApiBody({ type: FromQuotationDto, required: false })
  @ApiCreatedResponse({
    type: InvoiceResponse,
    description: 'Created as DRAFT from an APPROVED quotation (D22)',
  })
  createFromQuotation(
    @CurrentUser() user: AuthUser,
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @Body() dto: FromQuotationDto,
  ): Promise<InvoiceResponse> {
    return this.invoices.createFromQuotation(user, quotationId, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List invoices',
    description:
      'A User gets their own invoices, an Admin gets all. Filters: status, search (number or customer), page, pageSize.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed. The message lists every problem',
  })
  @ApiOkResponse({
    type: InvoiceListResponse,
    description: 'A User gets their own invoices, an Admin gets all',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: DocListQueryDto,
  ): Promise<Paged<InvoiceListItemResponse>> {
    return this.invoices.list(user, query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get one invoice',
    description:
      'With items and, for an invoice made from a quotation, its quotation number. A User gets 403 if it belongs to another user (Admins see all).',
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
  @ApiOkResponse({ type: InvoiceResponse })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<InvoiceResponse> {
    return this.invoices.get(user, id);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Edit an invoice',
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
    type: InvoiceResponse,
    description:
      'Full update, items replaced. Status and reject reason are kept; a missing issueDate keeps the stored one.',
  })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not the owner (admins included)' })
  @ApiConflictResponse({
    description:
      'Not DRAFT or REJECTED, or the invoices of its quotation would exceed the quotation subtotal (D22)',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInvoiceDto,
  ): Promise<InvoiceResponse> {
    return this.invoices.update(user, id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete an invoice',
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
    return this.invoices.remove(user, id);
  }

  @Put(':id/submit')
  @ApiOperation({
    summary: 'Submit an invoice',
    description:
      'DRAFT or REJECTED -> SUBMITTED. Notifies every active admin (in app, LINE and email).',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiOkResponse({
    type: InvoiceResponse,
    description: 'DRAFT or REJECTED -> SUBMITTED; notifies all active admins',
  })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not the owner (admins included)' })
  @ApiConflictResponse({
    description:
      'Not DRAFT or REJECTED, or a resubmit would put the invoices of its quotation over the quotation subtotal (D22)',
  })
  submit(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<InvoiceResponse> {
    return this.invoices.submit(user, id);
  }

  @Put(':id/approve')
  @ApiOperation({
    summary: 'Approve an invoice',
    description:
      'Admin only. SUBMITTED -> APPROVED. The invoice is then locked and receipts can be recorded. Notifies the owner.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @Roles('ADMIN')
  @ApiOkResponse({
    type: InvoiceResponse,
    description:
      'SUBMITTED -> APPROVED; an admin may approve their own (D8); notifies the owner',
  })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Not an admin' })
  @ApiConflictResponse({ description: 'Not SUBMITTED' })
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<InvoiceResponse> {
    return this.invoices.approve(user, id);
  }

  @Put(':id/reject')
  @ApiOperation({
    summary: 'Reject an invoice',
    description:
      'Admin only. SUBMITTED -> REJECTED with a required reason. The owner can edit and submit again. Notifies the owner.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @Roles('ADMIN')
  @ApiOkResponse({
    type: InvoiceResponse,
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
  ): Promise<InvoiceResponse> {
    return this.invoices.reject(user, id, dto.reason);
  }
}
