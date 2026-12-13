import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { PdfKind } from "@/components/pdf/pdf-source";
import TemplatePreview from "@/components/settings/template-preview";
import { companySettings } from "../../.storybook/mocks/data";

type Args = {
  kind: PdfKind;
  accentColor: string;
  titleQuotation: string;
  titleInvoice: string;
  titleReceipt: string;
  terms: string;
  showLogo: boolean;
  showBankDetails: boolean;
  showNotes: boolean;
  showSignatures: boolean;
  companyName: string;
};

/** The template editor's live preview: the sample documents (components/pdf/sample-data.ts) with the options below. */
const meta: Meta<Args> = {
  title: "PDF/Template preview (sample data)",
  render: (a) => (
    <TemplatePreview
      kind={a.kind}
      company={{ ...companySettings, companyName: a.companyName }}
      config={{
        accentColor: a.accentColor,
        titles: { quotation: a.titleQuotation, invoice: a.titleInvoice, receipt: a.titleReceipt },
        terms: a.terms || null,
        showLogo: a.showLogo,
        showBankDetails: a.showBankDetails,
        showNotes: a.showNotes,
        showSignatures: a.showSignatures,
      }}
    />
  ),
  args: {
    kind: "quotation",
    accentColor: "#12352B",
    titleQuotation: "QUOTATION",
    titleInvoice: "INVOICE",
    titleReceipt: "RECEIPT",
    terms: "",
    showLogo: true,
    showBankDetails: true,
    showNotes: true,
    showSignatures: true,
    companyName: companySettings.companyName,
  },
  argTypes: {
    kind: { control: "inline-radio", options: ["quotation", "invoice", "receipt"] },
    accentColor: { control: "color" },
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Quotation: Story = {};
export const Invoice: Story = { args: { kind: "invoice" } };
export const Receipt: Story = { args: { kind: "receipt" } };
export const Custom: Story = {
  args: { accentColor: "#5B4AD6", titleQuotation: "PRICE QUOTE", terms: "Payment within 30 days.", showSignatures: false },
};
