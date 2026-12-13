import type { CompanySettings } from '../generated/prisma/client.js';
import type { CompanySettingsResponse } from './dto/company-settings.response.js';
import { resolveTemplateConfig } from './template-config.js';

export function toCompanySettings(row: CompanySettings): CompanySettingsResponse {
  return {
    companyName: row.companyName,
    address: row.address,
    phone: row.phone,
    email: row.email,
    taxId: row.taxId,
    logoUrl: row.logoUrl,
    headerText: row.headerText,
    footerText: row.footerText,
    bankName: row.bankName,
    bankAccountName: row.bankAccountName,
    bankAccountNo: row.bankAccountNo,
    swiftCode: row.swiftCode,
    financeEmail: row.financeEmail,
    defaultVatRate: row.defaultVatRate.toFixed(2),
    defaultQuoteValidDays: row.defaultQuoteValidDays,
    templateConfig: resolveTemplateConfig(row.templateConfig),
    updatedAt: row.updatedAt.toISOString(),
  };
}
