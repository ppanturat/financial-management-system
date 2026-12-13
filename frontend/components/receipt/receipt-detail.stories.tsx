import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ReceiptDetail } from "@/components/receipt/receipt-detail";
import { documentRoutes, get, outcomeArg, replyFor, roleArg, stateArg, type LoadState, type Outcome } from "../../.storybook/mocks/api";
import { ownerArg, paymentMethodArg, statusArg } from "../../.storybook/mocks/args";
import { buildReceipt, type ReceiptArgs } from "../../.storybook/mocks/data";

type Args = ReceiptArgs & { state: LoadState; actionOutcome: Outcome };

/** Every button calls the mock API (see Actions); `actionOutcome` decides the answer. */
const meta: Meta<Args> = {
  title: "Screens/Receipts/Detail",
  render: () => <ReceiptDetail id="rc-story" />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/receipts/rc-story" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      const { receipt, invoice } = buildReceipt(a);
      return [
        get("/receipt/rc-story", replyFor(a.state, receipt, receipt, "Receipt not found")),
        ...documentRoutes("/receipt", [receipt], a.actionOutcome),
        ...documentRoutes("/invoice", [invoice]),
      ];
    },
  },
  args: {
    role: "USER",
    state: "data",
    status: "APPROVED",
    owner: "me",
    amount: "10000.00",
    paymentMethod: "BANK_TRANSFER",
    paymentDate: "2026-12-12",
    transactionRef: "KBANK 1234 5678",
    receivedBy: "Ben Sales",
    rejectReason: "Slip does not match",
    invoiceStatus: "APPROVED",
    invoiceTotal: "29211.00",
    otherReceipts: "5000.00",
    actionOutcome: "succeeds",
  },
  argTypes: {
    role: roleArg,
    state: stateArg(["data", "loading", "error", "offline", "not found"]),
    status: statusArg,
    owner: ownerArg,
    paymentMethod: paymentMethodArg,
    invoiceStatus: statusArg,
    actionOutcome: outcomeArg,
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Approved: Story = {};
export const DraftOwner: Story = { name: "Draft (owner)", args: { status: "DRAFT" } };
export const SubmittedAdmin: Story = { name: "Submitted (admin: approve / reject)", args: { role: "ADMIN", owner: "someone else", status: "SUBMITTED" } };
export const Rejected: Story = { name: "Rejected (owner)", args: { status: "REJECTED" } };
export const Cash: Story = { name: "Cash, no reference", args: { paymentMethod: "CASH", transactionRef: "" } };
export const NotFound: Story = { args: { state: "not found" } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };
