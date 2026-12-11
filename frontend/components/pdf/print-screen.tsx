"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/auth-provider";
import { loadPdfData, PDF_ERROR } from "./load-pdf-data";
import type { PdfKind, PdfSource } from "./pdf-source";
import type { CompanySettings } from "./types";

const PdfPreview = dynamic(() => import("./pdf-preview"), {
  ssr: false,
  loading: () => <p className="p-8 text-muted">Loading PDF...</p>,
});

function Loader({ kind, id }: { kind: PdfKind; id: string }) {
  const [state, setState] = useState<{ source: PdfSource; company: CompanySettings } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadPdfData(kind, id)
      .then((result) => {
        if (!cancelled) setState(result);
      })
      .catch(() => {
        if (!cancelled) setError(PDF_ERROR);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, id]);

  if (error) return <p role="alert" className="p-8 text-danger">{error}</p>;
  if (!state) return <p className="p-8 text-muted">Loading...</p>;
  return <PdfPreview source={state.source} company={state.company} />;
}

/* Preview screen for one document: /quotation/:id/print, /invoice/:id/print, /receipt/:id/print. */
export function PrintScreen({ kind, id }: { kind: PdfKind; id: string }) {
  return (
    <RequireAuth>
      <Loader kind={kind} id={id} />
    </RequireAuth>
  );
}
