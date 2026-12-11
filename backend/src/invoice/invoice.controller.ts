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
  ApiTags,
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
  @ApiOkResponse({ type: InvoiceResponse })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<InvoiceResponse> {
    return this.invoices.get(user, id);
  }

  @Put(':id')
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
