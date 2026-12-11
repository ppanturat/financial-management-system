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
  ApiOkResponse,
  ApiPayloadTooLargeResponse,
  ApiTags,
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
  @ApiOkResponse({ type: CompanySettingsResponse, description: 'Any logged-in user (the PDFs need it)' })
  get(): Promise<CompanySettingsResponse> {
    return this.settings.getCompany();
  }

  @Patch()
  @Roles('ADMIN')
  @ApiOkResponse({ type: CompanySettingsResponse })
  @ApiBadRequestResponse({ description: 'Invalid field, or a field that is not allowed (logoUrl)' })
  update(@Body() dto: UpdateCompanySettingsDto): Promise<CompanySettingsResponse> {
    return this.settings.updateCompany(dto);
  }

  @Post('logo')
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
  uploadLogo(@UploadedFile() file: UploadedLogo | undefined): Promise<LogoUploadResponse> {
    return this.settings.uploadLogo(file);
  }
}
