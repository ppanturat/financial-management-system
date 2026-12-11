import { api, ApiError } from "@/lib/api";
import type { PdfKind, PdfSource } from "./pdf-source";
import type { CompanySettings } from "./types";

// Used until the backend has GET /settings/company (docs/api.md, PLAN: B).
// The PDF then prints without the company header and bank details.
const EMPTY_COMPANY: CompanySettings = {
  companyName: "",
  address: "",
  phone: "",
  email: "",
  taxId: "",
  logoUrl: "",
  headerText: null,
  footerText: null,
  bankName: "",
  bankAccountName: "",
  bankAccountNo: "",
  swiftCode: "",
  financeEmail: "",
};

async function loadCompany(): Promise<CompanySettings> {
  try {
    return await api<CompanySettings>("/settings/company");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return EMPTY_COMPANY;
    throw err;
  }
}

export async function loadPdfData(kind: PdfKind, id: string) {
  const [data, company] = await Promise.all([api<PdfSource["data"]>(`/${kind}/${id}`), loadCompany()]);
  return { source: { kind, data } as PdfSource, company };
}

export const PDF_ERROR = "We couldn't load this document. Check your connection and try again.";
