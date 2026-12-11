import { InvoicePdf } from "./invoice-pdf";
import { QuotationPdf } from "./quotation-pdf";
import { ReceiptPdf } from "./receipt-pdf";
import { registerPdfFonts } from "./fonts";
import type { CompanySettings, InvoiceDetail, QuotationDetail, ReceiptDetail } from "./types";

registerPdfFonts("/fonts");

export type PdfKind = "quotation" | "invoice" | "receipt";

export type PdfSource =
  | { kind: "quotation"; data: QuotationDetail }
  | { kind: "invoice"; data: InvoiceDetail }
  | { kind: "receipt"; data: ReceiptDetail };

export function buildDocument(source: PdfSource, company: CompanySettings) {
  switch (source.kind) {
    case "quotation":
      return <QuotationPdf quotation={source.data} company={company} />;
    case "invoice":
      return <InvoicePdf invoice={source.data} company={company} />;
    case "receipt":
      return <ReceiptPdf receipt={source.data} company={company} />;
  }
}
