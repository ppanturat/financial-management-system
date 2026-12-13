import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { DownloadPdfButton } from "@/components/pdf/download-pdf-button";
import PdfPreview from "@/components/pdf/pdf-preview";
import type { PdfKind, PdfSource } from "@/components/pdf/pdf-source";
import { PrintScreen } from "@/components/pdf/print-screen";
import { sampleSource } from "@/components/pdf/sample-data";
import { DEFAULT_TEMPLATE_CONFIG, type TemplateConfig } from "@/components/pdf/template-config";
import type { CompanySettings } from "@/components/pdf/types";
import { LOADING, fail, get, ok } from "../../.storybook/mocks/api";
import {
  companySettings,
  companyWithCustomTemplate,
  customTemplate,
  invoice,
  quotation,
  receipt,
} from "../../.storybook/mocks/data";

/**
 * The real PDFs (@react-pdf/renderer) in the real viewer, PdfPreview, which the print pages use.
 * - DRAFT (and SUBMITTED, REJECTED) print a "DRAFT" watermark and use the company's current template.
 * - APPROVED uses its templateSnapshot when it has one (D29), otherwise the current template.
 * Each story says which template it should show, so a wrong one is easy to spot.
 */
const meta: Meta<typeof PdfPreview> = {
  title: "PDF/Documents",
  component: PdfPreview,
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj<typeof PdfPreview>;

const approvedDocs = { quotation, invoice, receipt } as const;

function doc(kind: PdfKind, status: "DRAFT" | "APPROVED", templateSnapshot: TemplateConfig | null): PdfSource {
  const approved = approvedDocs[kind];
  const data = {
    ...approved,
    status,
    approvedBy: status === "APPROVED" ? approved.approvedBy : null,
    approvedAt: status === "APPROVED" ? approved.approvedAt : null,
    templateSnapshot,
  };
  return { kind, data } as PdfSource;
}

const story = (name: string, source: PdfSource, company: CompanySettings): Story => ({
  name,
  args: { source, company },
});

const defaultCompany = companySettings;
const customCompany = companyWithCustomTemplate;

// ---------- Quotation ----------

export const QuotationDraft = story("Quotation, draft, default template", doc("quotation", "DRAFT", null), defaultCompany);
export const QuotationDraftCustom = story("Quotation, draft, custom template", doc("quotation", "DRAFT", null), customCompany);
export const QuotationApproved = story(
  "Quotation, approved, no snapshot, default template",
  doc("quotation", "APPROVED", null),
  defaultCompany,
);
export const QuotationApprovedNoSnapshotCustom = story(
  "Quotation, approved, no snapshot, custom template",
  doc("quotation", "APPROVED", null),
  customCompany,
);
export const QuotationApprovedSnapshotCustom = story(
  "Quotation, approved, custom snapshot (company now default)",
  doc("quotation", "APPROVED", customTemplate),
  defaultCompany,
);
export const QuotationApprovedSnapshotDefault = story(
  "Quotation, approved, default snapshot (company now custom)",
  doc("quotation", "APPROVED", DEFAULT_TEMPLATE_CONFIG),
  customCompany,
);

// ---------- Invoice ----------

export const InvoiceDraft = story("Invoice, draft, default template", doc("invoice", "DRAFT", null), defaultCompany);
export const InvoiceDraftCustom = story("Invoice, draft, custom template", doc("invoice", "DRAFT", null), customCompany);
export const InvoiceApproved = story("Invoice, approved, no snapshot, default template", doc("invoice", "APPROVED", null), defaultCompany);
export const InvoiceApprovedNoSnapshotCustom = story(
  "Invoice, approved, no snapshot, custom template",
  doc("invoice", "APPROVED", null),
  customCompany,
);
export const InvoiceApprovedSnapshotCustom = story(
  "Invoice, approved, custom snapshot (company now default)",
  doc("invoice", "APPROVED", customTemplate),
  defaultCompany,
);
export const InvoiceApprovedSnapshotDefault = story(
  "Invoice, approved, default snapshot (company now custom)",
  doc("invoice", "APPROVED", DEFAULT_TEMPLATE_CONFIG),
  customCompany,
);

// ---------- Receipt ----------

export const ReceiptDraft = story("Receipt, draft, default template", doc("receipt", "DRAFT", null), defaultCompany);
export const ReceiptDraftCustom = story("Receipt, draft, custom template", doc("receipt", "DRAFT", null), customCompany);
export const ReceiptApproved = story("Receipt, approved, no snapshot, default template", doc("receipt", "APPROVED", null), defaultCompany);
export const ReceiptApprovedNoSnapshotCustom = story(
  "Receipt, approved, no snapshot, custom template",
  doc("receipt", "APPROVED", null),
  customCompany,
);
export const ReceiptApprovedSnapshotCustom = story(
  "Receipt, approved, custom snapshot (company now default)",
  doc("receipt", "APPROVED", customTemplate),
  defaultCompany,
);
export const ReceiptApprovedSnapshotDefault = story(
  "Receipt, approved, default snapshot (company now custom)",
  doc("receipt", "APPROVED", DEFAULT_TEMPLATE_CONFIG),
  customCompany,
);

// ---------- Other cases ----------

export const NoCompanySettings = story(
  "Invoice, company settings missing (no header or bank details)",
  doc("invoice", "APPROVED", null),
  {
    ...companySettings,
    companyName: "",
    address: "",
    phone: "",
    email: "",
    taxId: "",
    logoUrl: "",
    footerText: null,
    bankName: "",
    bankAccountName: "",
    bankAccountNo: "",
    swiftCode: "",
    financeEmail: "",
    templateConfig: undefined,
  },
);

/** The made-up documents the template editor previews (sample-data.ts). */
export const SampleData = story("Sample quotation (template editor data)", sampleSource("quotation"), defaultCompany);

// ---------- Print pages (/quotation/:id/print etc.) ----------

const printRoutes = [
  get("/quotation/q-1", ok(quotation)),
  get("/invoice/inv-1", ok({ ...invoice, templateSnapshot: customTemplate })),
  get("/receipt/rc-1", ok(receipt)),
  get("/settings/company", ok(companySettings)),
];

export const PrintQuotation: StoryObj<typeof PrintScreen> = {
  name: "Print page, quotation",
  render: () => <PrintScreen kind="quotation" id="q-1" />,
  parameters: { api: printRoutes },
};
export const PrintInvoice: StoryObj<typeof PrintScreen> = {
  name: "Print page, invoice (custom snapshot)",
  render: () => <PrintScreen kind="invoice" id="inv-1" />,
  parameters: { api: printRoutes },
};
export const PrintReceipt: StoryObj<typeof PrintScreen> = {
  name: "Print page, receipt",
  render: () => <PrintScreen kind="receipt" id="rc-1" />,
  parameters: { api: printRoutes },
};
export const PrintNoCompany: StoryObj<typeof PrintScreen> = {
  name: "Print page, company settings 404",
  render: () => <PrintScreen kind="quotation" id="q-1" />,
  parameters: { api: [get("/settings/company", fail(404, "Company settings not found")), ...printRoutes] },
};
export const PrintLoading: StoryObj<typeof PrintScreen> = {
  name: "Print page, loading",
  render: () => <PrintScreen kind="quotation" id="q-1" />,
  parameters: { api: [get("/quotation/q-1", LOADING), ...printRoutes] },
};
export const PrintError: StoryObj<typeof PrintScreen> = {
  name: "Print page, error",
  render: () => <PrintScreen kind="quotation" id="missing" />,
  parameters: { api: [get("/quotation/missing", fail(404, "Quotation not found")), ...printRoutes] },
};
export const PrintLoggedOut: StoryObj<typeof PrintScreen> = {
  name: "Print page, logged out (goes to /login)",
  render: () => <PrintScreen kind="quotation" id="q-1" />,
  parameters: { user: null, api: printRoutes },
};

// ---------- Download button ----------

export const DownloadButton: StoryObj<typeof DownloadPdfButton> = {
  name: "Download button",
  render: () => (
    <div className="flex flex-wrap gap-2.5 p-4">
      <DownloadPdfButton kind="quotation" id="q-1" />
    </div>
  ),
  parameters: { api: printRoutes },
};

export const DownloadButtonError: StoryObj<typeof DownloadPdfButton> = {
  name: "Download button, fails",
  render: () => (
    <div className="flex flex-wrap gap-2.5 p-4">
      <DownloadPdfButton kind="quotation" id="q-1" />
    </div>
  ),
  parameters: { api: [get("/quotation/q-1", fail(500, "Internal server error")), ...printRoutes] },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Download PDF" }));
    await expect(await canvas.findByRole("alert")).toBeVisible();
  },
};

