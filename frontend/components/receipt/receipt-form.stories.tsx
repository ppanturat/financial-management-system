import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ReceiptEdit, ReceiptNew } from "@/components/receipt/receipt-form-pages";
import { documentRoutes, get, outcomeArg, replyFor, roleArg, stateArg, type LoadState, type Outcome } from "../../.storybook/mocks/api";
import { ownerArg, paymentMethodArg, statusArg } from "../../.storybook/mocks/args";
import { buildReceipt, type ReceiptArgs } from "../../.storybook/mocks/data";

type Args = ReceiptArgs & { mode: "new" | "edit"; query: string; state: LoadState; saveOutcome: Outcome };

/**
 * New: /receipts/new?invoiceId=… ("Record payment" on an invoice). The form only opens for an APPROVED
 * invoice with something left to pay. Edit: ReceiptEdit loads the receipt and its invoice.
 * Save goes to the mock API (see Actions).
 */
const meta: Meta<Args> = {
  title: "Screens/Receipts/Form",
  render: ({ mode }) => (mode === "new" ? <ReceiptNew /> : <ReceiptEdit id="rc-story" />),
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/receipts/new" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      const { receipt, invoice } = buildReceipt(a);
      return [
        get("/invoice/inv-story", replyFor(a.state, invoice, invoice, "Invoice not found")),
        get("/receipt/rc-story", replyFor(a.state, receipt, receipt, "Receipt not found")),
        ...documentRoutes("/receipt", [receipt], a.saveOutcome),
      ];
    },
  },
  args: {
    mode: "new",
    query: "invoiceId=inv-story",
    role: "USER",
    state: "data",
    saveOutcome: "succeeds",
    status: "DRAFT",
    owner: "me",
    amount: "2000.00",
    paymentMethod: "BANK_TRANSFER",
    paymentDate: "2026-12-13",
    transactionRef: "",
    receivedBy: "",
    rejectReason: "Slip does not match",
    invoiceStatus: "APPROVED",
    invoiceTotal: "29211.00",
    otherReceipts: "15000.00",
  },
  argTypes: {
    mode: { control: "inline-radio", options: ["new", "edit"] },
    query: { control: "text", description: 'New only: the URL query. "invoiceId=inv-story" or empty.' },
    role: roleArg,
    state: stateArg(["data", "loading", "error", "not found"]),
    saveOutcome: outcomeArg,
    status: { ...statusArg, description: "Edit only: the receipt's status." },
    owner: ownerArg,
    paymentMethod: paymentMethodArg,
    invoiceStatus: statusArg,
    otherReceipts: { control: "text", description: "Other receipts on the invoice that are not rejected: they lower what is left." },
  },
};
export default meta;

type Story = StoryObj<Args>;

export const New: Story = { name: "New (record payment)" };
export const NoInvoice: Story = { name: "New, no invoice chosen", args: { query: "" } };
export const InvoiceNotApproved: Story = { name: "New, invoice not approved", args: { invoiceStatus: "SUBMITTED" } };
export const NothingLeft: Story = { name: "New, invoice already paid", args: { otherReceipts: "29211.00", amount: "0" } };
export const ValidationErrors: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.clear(await canvas.findByLabelText(/Amount/));
    await userEvent.click(await canvas.findByRole("button", { name: "Save draft" }));
  },
};
export const SaveFails: Story = { name: "New, save fails (500)", args: { saveOutcome: "fails (500)" } };
export const EditDraft: Story = { name: "Edit a draft", args: { mode: "edit" } };
export const EditLocked: Story = { name: "Edit not allowed (approved)", args: { mode: "edit", status: "APPROVED" } };
