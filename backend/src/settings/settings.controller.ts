import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../auth/index.js';
// DTO classes are imported as values on purpose: Nest reads them at runtime to validate the body.
import {
  CompanySettingsResponse,
  LogoUploadResponse,
} from './dto/company-settings.response.js';
import { UpdateCompanySettingsDto } from './dto/update-company-settings.dto.js';
import { MAX_LOGO_BYTES, type UploadedLogo } from './logo-storage.js';
import { SettingsService } from './settings.service.js';

// Every route needs a login (global JwtAuthGuard); no @Roles means any logged-in user.
@ApiTags('settings')
@ApiBearerAuth()
@Controller('settings/company')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @ApiOperation({
    summary: 'Get the company profile and print template',
    description:
      'Any logged-in user (the PDFs need it). Includes templateConfig, always complete (D24).',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiOkResponse({
    type: CompanySettingsResponse,
    description: 'Any logged-in user (the PDFs need it)',
  })
  get(): Promise<CompanySettingsResponse> {
    return this.settings.getCompany();
  }

  @Patch()
  @ApiOperation({
    summary: 'Update the company profile and print template',
    description:
      'Admin only. Send only the fields to change. templateConfig is merged with the stored one. logoUrl cannot be set here.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiForbiddenResponse({ description: 'Not an admin' })
  @Roles('ADMIN')
  @ApiOkResponse({ type: CompanySettingsResponse })
  @ApiBadRequestResponse({
    description: 'Invalid field, or a field that is not allowed (logoUrl)',
  })
  update(
    @Body() dto: UpdateCompanySettingsDto,
  ): Promise<CompanySettingsResponse> {
    return this.settings.updateCompany(dto);
  }

  @Post('logo')
  @ApiOperation({
    summary: 'Upload the company logo',
    description:
      'Admin only. multipart/form-data, field "file": PNG or JPG, at most 2 MB. Returns the public logoUrl.',
  })
  @ApiUnauthorizedResponse({
    description: 'Not logged in, or the access token has expired',
  })
  @ApiForbiddenResponse({ description: 'Not an admin' })
  @Roles('ADMIN')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_LOGO_BYTES, files: 1 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiCreatedResponse({ type: LogoUploadResponse })
  @ApiBadRequestResponse({ description: 'No file, or not a PNG or JPG' })
  @ApiPayloadTooLargeResponse({ description: 'Larger than 2 MB' })
  uploadLogo(
    @UploadedFile() file: UploadedLogo | undefined,
  ): Promise<LogoUploadResponse> {
    return this.settings.uploadLogo(file);
  }
}
