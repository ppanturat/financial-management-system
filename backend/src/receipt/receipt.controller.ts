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
  ApiTags,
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
  @ApiOkResponse({ type: ReceiptResponse })
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReceiptResponse> {
    return this.receipts.get(user, id);
  }

  @Put(':id')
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
