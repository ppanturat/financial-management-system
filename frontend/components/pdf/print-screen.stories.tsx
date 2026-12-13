import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { PdfKind } from "@/components/pdf/pdf-source";
import { PrintScreen } from "@/components/pdf/print-screen";
import { get, replyFor, roleArg, stateArg, type LoadState, type Role } from "../../.storybook/mocks/api";
import { statusArg } from "../../.storybook/mocks/args";
import { companySettings, customTemplate, invoice, quotation, receipt, type DocStatusArg } from "../../.storybook/mocks/data";

type Args = {
  kind: PdfKind;
  role: Role;
  status: DocStatusArg;
  /** The answer to GET /<kind>/:id. */
  state: LoadState;
  /** The answer to GET /settings/company. "not found" prints without the company. */
  companyState: LoadState;
  /** APPROVED only in real data: the document carries a custom template snapshot (D29). */
  customSnapshot: boolean;
};

const docs = { quotation, invoice, receipt } as const;

/**
 * The print pages (/quotation/:id/print, /invoice/:id/print, /receipt/:id/print). PrintScreen loads the
 * document and the company from the mock API (see Actions), then shows the PDF viewer.
 */
const meta: Meta<Args> = {
  title: "PDF/Print page",
  render: ({ kind }) => <PrintScreen kind={kind} id="story" />,
  parameters: {
    layout: "fullscreen",
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      const approved = a.status === "APPROVED";
      const doc = {
        ...docs[a.kind],
        status: a.status,
        approvedBy: approved ? docs[a.kind].approvedBy : null,
        approvedAt: approved ? docs[a.kind].approvedAt : null,
        templateSnapshot: a.customSnapshot ? customTemplate : null,
      };
      const label = a.kind[0].toUpperCase() + a.kind.slice(1);
      return [
        get(`/${a.kind}/story`, replyFor(a.state, doc, doc, `${label} not found`)),
        get("/settings/company", replyFor(a.companyState, companySettings, companySettings, "Company settings not found")),
      ];
    },
  },
  args: { kind: "quotation", role: "USER", status: "APPROVED", state: "data", companyState: "data", customSnapshot: false },
  argTypes: {
    kind: { control: "inline-radio", options: ["quotation", "invoice", "receipt"] },
    role: roleArg,
    status: statusArg,
    state: stateArg(["data", "loading", "error", "offline", "not found"]),
    companyState: stateArg(["data", "loading", "error", "not found"]),
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Quotation: Story = {};
export const Invoice: Story = { name: "Invoice (custom snapshot)", args: { kind: "invoice", customSnapshot: true } };
export const Receipt: Story = { args: { kind: "receipt" } };
export const Draft: Story = { name: "Draft (watermark)", args: { status: "DRAFT" } };
export const NoCompany: Story = { name: "Company settings 404", args: { companyState: "not found" } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "not found" } };
export const LoggedOut: Story = { name: "Logged out (goes to /login)", args: { role: "LOGGED_OUT" } };
