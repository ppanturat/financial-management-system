import { api } from "@/lib/api";
import type { PdfKind, PdfSource } from "./pdf-source";
import type { CompanySettings } from "./types";

export async function loadPdfData(kind: PdfKind, id: string) {
  const [data, company] = await Promise.all([
    api<PdfSource["data"]>(`/${kind}/${id}`),
    api<CompanySettings>("/settings/company"),
  ]);
  return { source: { kind, data } as PdfSource, company };
}

export const PDF_ERROR = "We couldn't load this document. Check your connection and try again.";
