import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CompanySettingsResponse,
  LogoUploadResponse,
} from './dto/company-settings.response.js';
import type { UpdateCompanySettingsDto } from './dto/update-company-settings.dto.js';
import {
  detectLogoType,
  LogoStorage,
  type UploadedLogo,
} from './logo-storage.js';
import { toCompanySettings } from './settings.mapper.js';
import { mergeTemplateConfig } from './template-config.js';

/** company_settings always has exactly one row, with this id (docs/schema.md). */
const COMPANY_ID = 1;
const MISSING_ROW = 'Company settings are not set up (row 1 is missing in company_settings)';

const missingRowToNotFound = (err: unknown): never => {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
    throw new NotFoundException(MISSING_ROW);
  }
  throw err;
};

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logos: LogoStorage,
  ) {}

  async getCompany(): Promise<CompanySettingsResponse> {
    const row = await this.prisma.companySettings.findUnique({
      where: { id: COMPANY_ID },
    });
    if (!row) throw new NotFoundException(MISSING_ROW);
    return toCompanySettings(row);
  }

  /** Partial update: a field left out stays; headerText and footerText: null or "" clears. */
  async updateCompany(dto: UpdateCompanySettingsDto): Promise<CompanySettingsResponse> {
    const { headerText, footerText, templateConfig, ...rest } = dto;
    // templateConfig is a partial patch: merge it with what is stored, then store the whole object.
    let mergedTemplate: Prisma.InputJsonValue | undefined;
    if (templateConfig !== undefined) {
      const current = await this.prisma.companySettings.findUnique({
        where: { id: COMPANY_ID },
        select: { templateConfig: true },
      });
      if (!current) throw new NotFoundException(MISSING_ROW);
      mergedTemplate = mergeTemplateConfig(current.templateConfig, templateConfig) as unknown as Prisma.InputJsonValue;
    }
    const row = await this.prisma.companySettings
      .update({
        where: { id: COMPANY_ID },
        data: {
          ...rest,
          templateConfig: mergedTemplate,
          headerText: headerText === undefined ? undefined : headerText || null,
          footerText: footerText === undefined ? undefined : footerText || null,
        },
      })
      .catch(missingRowToNotFound);
    return toCompanySettings(row);
  }

  async uploadLogo(file: UploadedLogo | undefined): Promise<LogoUploadResponse> {
    if (!file) {
      throw new BadRequestException('Send the image in a multipart field named "file"');
    }
    const type = detectLogoType(file.buffer);
    if (!type) throw new BadRequestException('The logo must be a PNG or JPG image');

    // Storage first: if the database write then fails we keep an unused file,
    // never a logoUrl that points at nothing.
    const logoUrl = await this.logos.upload(file.buffer, type);
    await this.prisma.companySettings
      .update({ where: { id: COMPANY_ID }, data: { logoUrl } })
      .catch(missingRowToNotFound);
    return { logoUrl };
  }
}
