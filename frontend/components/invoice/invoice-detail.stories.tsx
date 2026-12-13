import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { InvoiceDetail } from "@/components/invoice/invoice-detail";
import { documentRoutes, get, outcomeArg, replyFor, roleArg, stateArg, type LoadState, type Outcome } from "../../.storybook/mocks/api";
import { objectArg, ownerArg, statusArg } from "../../.storybook/mocks/args";
import { buildInvoice, editableLines, type InvoiceArgs } from "../../.storybook/mocks/data";

type Args = InvoiceArgs & { state: LoadState; actionOutcome: Outcome };

/**
 * The payments card lists `receipts`; paid and remaining are worked out from them (APPROVED count as
 * paid, everything not REJECTED uses up the total). Every button calls the mock API (see Actions).
 */
const meta: Meta<Args> = {
  title: "Screens/Invoices/Detail",
  render: () => <InvoiceDetail id="inv-story" />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/invoices/inv-story" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      const { invoice, receipts } = buildInvoice(a);
      return [
        get("/invoice/inv-story", replyFor(a.state, invoice, invoice, "Invoice not found")),
        ...documentRoutes("/invoice", [invoice], a.actionOutcome),
        ...documentRoutes("/receipt", receipts),
      ];
    },
  },
  args: {
    role: "USER",
    state: "data",
    status: "APPROVED",
    owner: "me",
    customerName: "Green Leaf Co., Ltd.",
    items: editableLines.slice(0, 2).map((l, i) => ({ ...l, quantity: "1", unitPrice: i ? "4800.00" : "22500.00" })),
    vatRate: "7.00",
    paymentTerms: "50% deposit, 30 days",
    dueDate: "2027-01-10",
    notes: "",
    rejectReason: "Wrong due date",
    fromQuotation: true,
    receipts: [
      { amount: "10000.00", status: "APPROVED", paymentMethod: "BANK_TRANSFER" },
      { amount: "5000.00", status: "SUBMITTED", paymentMethod: "CASH" },
      { amount: "900.00", status: "REJECTED", paymentMethod: "CREDIT_CARD" },
    ],
    actionOutcome: "succeeds",
  },
  argTypes: {
    role: roleArg,
    state: stateArg(["data", "loading", "error", "offline", "not found"]),
    status: statusArg,
    owner: ownerArg,
    items: objectArg("The lines: description, quantity, unitPrice (strings)."),
    receipts: objectArg("Receipts on this invoice: amount, status, paymentMethod."),
    actionOutcome: outcomeArg,
  },
};
export default meta;

type Story = StoryObj<Args>;

export const ApprovedWithPayments: Story = { name: "Approved, with payments" };
export const PaidInFull: Story = {
  name: "Approved, paid in full",
  args: { receipts: [{ amount: "29211.00", status: "APPROVED", paymentMethod: "BANK_TRANSFER" }] },
};
export const NoPayments: Story = { name: "Approved, no payments yet", args: { receipts: [] } };
export const DraftOwner: Story = { name: "Draft (owner)", args: { status: "DRAFT", receipts: [] } };
export const SubmittedAdmin: Story = {
  name: "Submitted (admin: approve / reject)",
  args: { role: "ADMIN", owner: "someone else", status: "SUBMITTED", receipts: [] },
};
export const Rejected: Story = { name: "Rejected (owner)", args: { status: "REJECTED", receipts: [] } };
export const Direct: Story = { name: "Created directly (no quotation)", args: { fromQuotation: false } };
export const NotFound: Story = { args: { state: "not found" } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };
