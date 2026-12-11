"use client";

import { PDFDownloadLink, PDFViewer } from "@react-pdf/renderer";
import { buildDocument, type PdfSource } from "./pdf-source";
import type { CompanySettings } from "./types";

export default function PdfPreview({ source, company }: { source: PdfSource; company: CompanySettings }) {
  const doc = buildDocument(source, company);
  return (
    <div className="flex h-screen flex-col">
      <div className="flex items-center justify-between gap-4 border-b border-line bg-card px-4 py-3">
        <span className="font-medium text-forest-900">{source.data.number}</span>
        <PDFDownloadLink
          document={doc}
          fileName={`${source.data.number}.pdf`}
          className="inline-flex h-11 items-center rounded-xl border border-line bg-card px-4 text-[15px] font-medium text-text outline-none focus-visible:ring-2 focus-visible:ring-lavender-500"
        >
          {({ loading }) => (loading ? "Preparing..." : "Download PDF")}
        </PDFDownloadLink>
      </div>
      <PDFViewer className="w-full flex-1" showToolbar>
        {doc}
      </PDFViewer>
    </div>
  );
}
