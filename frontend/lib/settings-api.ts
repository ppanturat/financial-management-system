// Typed calls for /settings/company (docs/api.md, Company settings). Every request goes through api().
import { api } from "@/lib/api";
import type { CompanySettings } from "@/components/pdf/types";
import type { TemplateConfig, TemplateConfigPatch } from "@/components/pdf/template-config";

/** GET and PATCH /settings/company: the fields the PDFs use, plus the defaults and the last change. */
export type CompanySettingsFull = CompanySettings & {
  /** Always complete in the API answer (D24). */
  templateConfig: TemplateConfig;
  defaultVatRate: string;
  defaultQuoteValidDays: number;
  updatedAt: string;
};

/**
 * Body of PATCH: only the fields to change. There is no logoUrl on purpose (the backend answers 400):
 * only the logo upload sets it. A required text field is "" when empty; header and footer may be null.
 */
export type CompanySettingsPatch = Partial<Omit<CompanySettings, "logoUrl" | "templateConfig">> & {
  /** Print template options (D24). Send only the fields to change; the backend merges them. */
  templateConfig?: TemplateConfigPatch;
};

export function getCompanySettings(signal?: AbortSignal): Promise<CompanySettingsFull> {
  return api<CompanySettingsFull>("/settings/company", { signal });
}

export function updateCompanySettings(patch: CompanySettingsPatch): Promise<CompanySettingsFull> {
  return api<CompanySettingsFull>("/settings/company", { method: "PATCH", body: patch });
}

/** POST multipart (field "file"): PNG or JPG, at most 2 MB. Answers 201 with the new public URL. */
export function uploadCompanyLogo(file: File): Promise<{ logoUrl: string }> {
  const body = new FormData();
  body.append("file", file);
  return api<{ logoUrl: string }>("/settings/company/logo", { method: "POST", body });
}
