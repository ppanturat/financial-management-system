import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { QuotationDetail } from "@/components/quotation/quotation-detail";
import { documentRoutes, get, outcomeArg, replyFor, roleArg, stateArg, type LoadState, type Outcome } from "../../.storybook/mocks/api";
import { objectArg, ownerArg, statusArg } from "../../.storybook/mocks/args";
import { buildQuotation, editableLines, type QuotationArgs } from "../../.storybook/mocks/data";

type Args = QuotationArgs & { state: LoadState; actionOutcome: Outcome };

/**
 * Submit, Approve, Reject, Delete, Edit, Create invoice and Download PDF all work against the mock API:
 * each request shows in Actions, and `actionOutcome` decides whether it succeeds.
 * Totals are worked out from `items` and `vatRate`, as the backend does.
 */
const meta: Meta<Args> = {
  title: "Screens/Quotations/Detail",
  render: () => <QuotationDetail id="q-story" />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/quotations/q-story" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      const doc = buildQuotation(a);
      return [
        get("/quotation/q-story", replyFor(a.state, doc, doc, "Quotation not found")),
        ...documentRoutes("/quotation", [doc], a.actionOutcome),
      ];
    },
  },
  args: {
    role: "USER",
    state: "data",
    status: "DRAFT",
    owner: "me",
    customerName: "Siam Bakery",
    items: editableLines,
    vatRate: "7.00",
    notes: "Price includes two rounds of changes.",
    rejectReason: "Hosting price is out of date",
    invoicedSubtotal: 0,
    actionOutcome: "succeeds",
  },
  argTypes: {
    role: roleArg,
    state: stateArg(["data", "loading", "error", "offline", "not found"]),
    status: statusArg,
    owner: ownerArg,
    items: objectArg("The lines: description, quantity, unitPrice (strings)."),
    invoicedSubtotal: { control: "number", description: "Subtotal already invoiced (D22). Equal to the subtotal hides Create invoice." },
    actionOutcome: outcomeArg,
  },
};
export default meta;

type Story = StoryObj<Args>;

export const DraftOwner: Story = { name: "Draft (owner: edit, submit, delete)" };
export const DraftAdmin: Story = { name: "Draft (admin, not owner)", args: { role: "ADMIN", owner: "someone else" } };
export const SubmittedAdmin: Story = { name: "Submitted (admin: approve / reject)", args: { role: "ADMIN", owner: "someone else", status: "SUBMITTED" } };
export const SubmittedOwner: Story = { name: "Submitted (owner, locked)", args: { status: "SUBMITTED" } };
export const Approved: Story = { name: "Approved (partly invoiced)", args: { status: "APPROVED", invoicedSubtotal: 25500 } };
export const FullyInvoiced: Story = { name: "Approved (fully invoiced)", args: { status: "APPROVED", invoicedSubtotal: 1e9 } };
export const Rejected: Story = { name: "Rejected (owner)", args: { status: "REJECTED" } };
export const ActionFails: Story = { name: "Submit fails (409)", args: { actionOutcome: "fails (409)" } };
export const NotFound: Story = { args: { state: "not found" } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };
