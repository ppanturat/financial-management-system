import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import PdfPreview from "@/components/pdf/pdf-preview";
import type { PdfKind, PdfSource } from "@/components/pdf/pdf-source";
import { DEFAULT_TEMPLATE_CONFIG, type TemplateConfig } from "@/components/pdf/template-config";
import type { CompanySettings } from "@/components/pdf/types";
import { objectArg, paymentMethodArg, statusArg } from "../../.storybook/mocks/args";
import {
  companySettings,
  customTemplate,
  editableLines,
  invoice,
  quotation,
  receipt,
  toLines,
  totals,
  type DocStatusArg,
  type LineInput,
} from "../../.storybook/mocks/data";
import type { Receipt } from "@/lib/receipt-api";

type Args = {
  kind: PdfKind;
  status: DocStatusArg;
  /**
   * Where the template comes from (D29). "company template": no snapshot, so the PDF uses the
   * company's current template (the options below). "snapshot": the document carries the options
   * below as its templateSnapshot, and the company's current template is `companyTemplate`.
   */
  templateFrom: "company template" | "snapshot";
  companyTemplate: "default" | "custom";
  accentColor: string;
  /** The title of this kind of document (the other two keep theirs). */
  title: string;
  terms: string;
  showLogo: boolean;
  showBankDetails: boolean;
  showNotes: boolean;
  showSignatures: boolean;
  customerName: string;
  items: LineInput[];
  vatRate: string;
  notes: string;
  /** Receipt only. */
  amount: string;
  paymentMethod: Receipt["paymentMethod"];
  companyName: string;
  /** Off = GET /settings/company answered 404: no header, logo or bank details. */
  hasCompanySettings: boolean;
};

const approvedDocs = { quotation, invoice, receipt } as const;

function templateFrom(a: Args): TemplateConfig {
  const base = a.companyTemplate === "custom" ? customTemplate : DEFAULT_TEMPLATE_CONFIG;
  return {
    accentColor: a.accentColor,
    titles: { ...base.titles, [a.kind]: a.title },
    terms: a.terms || null,
    showLogo: a.showLogo,
    showBankDetails: a.showBankDetails,
    showNotes: a.showNotes,
    showSignatures: a.showSignatures,
  };
}

function sourceFrom(a: Args): { source: PdfSource; company: CompanySettings } {
  const options = templateFrom(a);
  const current = a.templateFrom === "snapshot" ? (a.companyTemplate === "custom" ? customTemplate : DEFAULT_TEMPLATE_CONFIG) : options;
  const doc = approvedDocs[a.kind];
  const approved = a.status === "APPROVED";
  const data = {
    ...doc,
    status: a.status,
    approvedBy: approved ? doc.approvedBy : null,
    approvedAt: approved ? doc.approvedAt : null,
    templateSnapshot: a.templateFrom === "snapshot" ? options : null,
    customerName: a.customerName,
    ...(a.kind === "receipt"
      ? { amount: a.amount, paymentMethod: a.paymentMethod }
      : { items: toLines(a.items), ...totals(a.items, a.vatRate), notes: a.notes || null }),
  };
  const company: CompanySettings = a.hasCompanySettings
    ? { ...companySettings, companyName: a.companyName, templateConfig: current }
    : {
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
  return { source: { kind: a.kind, data } as PdfSource, company };
}

/**
 * The real PDFs (@react-pdf/renderer) in PdfPreview, the viewer the print pages use. Every control
 * rebuilds the PDF. "Download PDF" in the bar downloads it.
 * - Not APPROVED: a "DRAFT" watermark.
 * - With a templateSnapshot the PDF uses it; without one, the company's current template (D29).
 * - The accent colour needs 4.5:1 contrast with white, or the default is used.
 */
const meta: Meta<Args> = {
  title: "PDF/Documents",
  parameters: { layout: "fullscreen" },
  render: (args) => {
    const { source, company } = sourceFrom(args);
    return <PdfPreview source={source} company={company} />;
  },
  args: {
    kind: "quotation",
    status: "DRAFT",
    templateFrom: "company template",
    companyTemplate: "default",
    accentColor: DEFAULT_TEMPLATE_CONFIG.accentColor,
    title: "QUOTATION",
    terms: "",
    showLogo: true,
    showBankDetails: true,
    showNotes: true,
    showSignatures: true,
    customerName: quotation.customerName,
    items: editableLines,
    vatRate: "7.00",
    notes: "Price includes two rounds of changes.",
    amount: receipt.amount,
    paymentMethod: receipt.paymentMethod,
    companyName: companySettings.companyName,
    hasCompanySettings: true,
  },
  argTypes: {
    kind: { control: "inline-radio", options: ["quotation", "invoice", "receipt"] },
    status: statusArg,
    templateFrom: { control: "inline-radio", options: ["company template", "snapshot"] },
    companyTemplate: {
      control: "inline-radio",
      options: ["default", "custom"],
      description: 'With "snapshot": the company\'s current template, which the PDF must ignore.',
    },
    accentColor: { control: "color" },
    items: objectArg("Quotation and invoice lines; totals are worked out from them."),
    paymentMethod: paymentMethodArg,
  },
};
export default meta;

type Story = StoryObj<Args>;

const custom: Partial<Args> = {
  accentColor: customTemplate.accentColor,
  terms: customTemplate.terms ?? "",
  showLogo: customTemplate.showLogo,
  showBankDetails: customTemplate.showBankDetails,
  showNotes: customTemplate.showNotes,
  showSignatures: customTemplate.showSignatures,
};
const kinds = {
  quotation: { kind: "quotation", title: "QUOTATION" },
  invoice: { kind: "invoice", title: "INVOICE" },
  receipt: { kind: "receipt", title: "RECEIPT" },
} as const;
const customTitle = { quotation: "PRICE QUOTE", invoice: "TAX INVOICE", receipt: "OFFICIAL RECEIPT" } as const;

/** The 6 cases for one kind of document. */
function cases(kind: PdfKind) {
  const k = kinds[kind];
  const c = { ...custom, title: customTitle[kind] };
  const label = kind[0].toUpperCase() + kind.slice(1);
  return {
    draft: { name: `${label}, draft, default template`, args: { ...k } },
    draftCustom: { name: `${label}, draft, custom template`, args: { ...k, ...c } },
    approved: { name: `${label}, approved, no snapshot, default template`, args: { ...k, status: "APPROVED" } },
    approvedCustom: { name: `${label}, approved, no snapshot, custom template`, args: { ...k, ...c, status: "APPROVED" } },
    snapshotCustom: {
      name: `${label}, approved, custom snapshot (company now default)`,
      args: { ...k, ...c, status: "APPROVED", templateFrom: "snapshot", companyTemplate: "default" },
    },
    snapshotDefault: {
      name: `${label}, approved, default snapshot (company now custom)`,
      args: { ...k, status: "APPROVED", templateFrom: "snapshot", companyTemplate: "custom" },
    },
  } satisfies Record<string, Story>;
}

const q = cases("quotation");
const i = cases("invoice");
const r = cases("receipt");

export const QuotationDraft: Story = q.draft;
export const QuotationDraftCustom: Story = q.draftCustom;
export const QuotationApproved: Story = q.approved;
export const QuotationApprovedNoSnapshotCustom: Story = q.approvedCustom;
export const QuotationApprovedSnapshotCustom: Story = q.snapshotCustom;
export const QuotationApprovedSnapshotDefault: Story = q.snapshotDefault;

export const InvoiceDraft: Story = i.draft;
export const InvoiceDraftCustom: Story = i.draftCustom;
export const InvoiceApproved: Story = i.approved;
export const InvoiceApprovedNoSnapshotCustom: Story = i.approvedCustom;
export const InvoiceApprovedSnapshotCustom: Story = i.snapshotCustom;
export const InvoiceApprovedSnapshotDefault: Story = i.snapshotDefault;

export const ReceiptDraft: Story = r.draft;
export const ReceiptDraftCustom: Story = r.draftCustom;
export const ReceiptApproved: Story = r.approved;
export const ReceiptApprovedNoSnapshotCustom: Story = r.approvedCustom;
export const ReceiptApprovedSnapshotCustom: Story = r.snapshotCustom;
export const ReceiptApprovedSnapshotDefault: Story = r.snapshotDefault;

export const NoCompanySettings: Story = {
  name: "Invoice, company settings missing (no header or bank details)",
  args: { ...kinds.invoice, status: "APPROVED", hasCompanySettings: false },
};

export const RejectedWatermark: Story = {
  name: "Quotation, rejected (still watermarked)",
  args: { status: "REJECTED" },
};
