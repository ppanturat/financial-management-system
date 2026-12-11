"use client";

import { useState } from "react";
import { loadPdfData, PDF_ERROR } from "./load-pdf-data";
import type { PdfKind } from "./pdf-source";

/*
  PDF logic for when implement download button in the frontend. 
  Usage:
  <DownloadPdfButton kind="invoice" id={invoice.id} /> 
  kind can be "quotation", "invoice" or "receipt"
*/

export function DownloadPdfButton({ kind, id }: { kind: PdfKind; id: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const { source, company } = await loadPdfData(kind, id);
      const [{ pdf }, { buildDocument }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./pdf-source"),
      ]);
      const blob = await pdf(buildDocument(source, company)).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${source.data.number}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError(PDF_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    // "contents" keeps the button in the parent action row; the error then goes
    // last on its own line (needs a flex-wrap parent, as on the detail pages).
    <div className="contents">
      <button
        type="button"
        onClick={download}
        disabled={busy}
        aria-label="Download PDF"
        className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-line bg-card px-4 text-[15px] font-medium text-text outline-none focus-visible:ring-2 focus-visible:ring-lavender-500 disabled:opacity-60"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" />
        </svg>
        <span className="hidden sm:inline">{busy ? "Preparing..." : "Download PDF"}</span>
      </button>
      {error ? (
        <p role="alert" className="order-last basis-full text-[13px] text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
