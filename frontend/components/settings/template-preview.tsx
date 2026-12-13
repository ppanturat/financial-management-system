"use client";

import { PDFViewer } from "@react-pdf/renderer";
import { sampleSource } from "@/components/pdf/sample-data";
import { buildDocument, type PdfKind } from "@/components/pdf/pdf-source";
import { resolveTemplateConfig, type TemplateConfig } from "@/components/pdf/template-config";
import type { CompanySettingsFull } from "@/lib/settings-api";

/** Live PDF of a sample document with the unsaved template and the saved company details. */
export default function TemplatePreview({
  kind,
  company,
  config,
}: {
  kind: PdfKind;
  company: CompanySettingsFull;
  config: TemplateConfig;
}) {
  const doc = buildDocument(sampleSource(kind), { ...company, templateConfig: resolveTemplateConfig(config) });
  return (
    <PDFViewer className="h-[70vh] min-h-[28rem] w-full rounded-xl border border-line" showToolbar={false}>
      {doc}
    </PDFViewer>
  );
}
