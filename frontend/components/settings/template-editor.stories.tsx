import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import TemplatePage from "@/app/(app)/settings/template/page";
import type { CompanySettingsFull } from "@/lib/settings-api";
import { get, ok, outcomeArg, outcomeReply, replyFor, roleArg, stateArg, type LoadState, type Outcome, type Role } from "../../.storybook/mocks/api";
import { companySettings } from "../../.storybook/mocks/data";

type Args = {
  role: Role;
  state: LoadState;
  accentColor: string;
  titleQuotation: string;
  titleInvoice: string;
  titleReceipt: string;
  terms: string;
  showLogo: boolean;
  showBankDetails: boolean;
  showNotes: boolean;
  showSignatures: boolean;
  saveOutcome: Outcome;
};

/**
 * app/(app)/settings/template/page.tsx. The controls are the template stored on the server, which the
 * editor starts from; the preview is the real PDF viewer with sample data. Save sends PATCH (see Actions).
 */
const meta: Meta<Args> = {
  title: "Screens/Settings/Print template",
  render: () => <TemplatePage />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/settings/template" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      const settings: CompanySettingsFull = {
        ...companySettings,
        templateConfig: {
          accentColor: a.accentColor,
          titles: { quotation: a.titleQuotation, invoice: a.titleInvoice, receipt: a.titleReceipt },
          terms: a.terms || null,
          showLogo: a.showLogo,
          showBankDetails: a.showBankDetails,
          showNotes: a.showNotes,
          showSignatures: a.showSignatures,
        },
      };
      return [
        get("/settings/company", replyFor(a.state, settings, settings, "Company settings not found")),
        { method: "PATCH", path: "/settings/company", reply: outcomeReply(a.saveOutcome, () => ok(settings)) },
      ];
    },
  },
  args: {
    role: "ADMIN",
    state: "data",
    accentColor: "#12352B",
    titleQuotation: "QUOTATION",
    titleInvoice: "INVOICE",
    titleReceipt: "RECEIPT",
    terms: "",
    showLogo: true,
    showBankDetails: true,
    showNotes: true,
    showSignatures: true,
    saveOutcome: "succeeds",
  },
  argTypes: {
    role: roleArg,
    state: stateArg(["data", "loading", "error", "offline", "not found"]),
    accentColor: { control: "color", description: "Must have 4.5:1 contrast with white, or the PDF falls back to the default." },
    saveOutcome: outcomeArg,
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Default: Story = {};
export const Custom: Story = {
  name: "Customised",
  args: {
    accentColor: "#5B4AD6",
    titleQuotation: "PRICE QUOTE",
    titleInvoice: "TAX INVOICE",
    titleReceipt: "OFFICIAL RECEIPT",
    showBankDetails: false,
    terms: "Payment within 30 days. Late payments add 1.5% a month.",
  },
};
export const SaveFails: Story = { name: "Save fails (400)", args: { saveOutcome: "fails (400)" } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };
export const UserNotAllowed: Story = { name: "User (admin only)", args: { role: "USER" } };
