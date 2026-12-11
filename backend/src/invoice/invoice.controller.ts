import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/index.js';
// DTO classes are imported as values (not `import type`) on purpose: Nest reads them at
// runtime to validate the request, and a type-only import silently turns validation off.
import { DocListQueryDto, type Paged } from '../common/index.js';
import { CreateInvoiceDto } from './dto/create-invoice.dto.js';
import { FromQuotationDto } from './dto/from-quotation.dto.js';
import {
  InvoiceListItemResponse,
  InvoiceListResponse,
  InvoiceResponse,
} from './dto/invoice-response.dto.js';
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
}
