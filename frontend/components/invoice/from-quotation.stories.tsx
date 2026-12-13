import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FromQuotation } from "@/components/invoice/from-quotation";
import { QuotationPicker } from "@/components/invoice/quotation-picker";
import { documentRoutes, get, list, outcomeArg, replyFor, stateArg, type LoadState, type Outcome } from "../../.storybook/mocks/api";
import { objectArg } from "../../.storybook/mocks/args";
import { asRows, buildQuotation, editableLines, quotationRows, quotations, type LineInput, type RowArg } from "../../.storybook/mocks/data";

type Args = {
  step: "1: pick a quotation" | "2: how much";
  role: "ADMIN" | "USER";
  state: LoadState;
  /** Step 1: the approved quotations. */
  rows: RowArg[];
  /** Step 2: the quotation. */
  customerName: string;
  items: LineInput[];
  vatRate: string;
  invoicedSubtotal: number;
  createOutcome: Outcome;
};

/**
 * "Invoice from quotation" (D22). Step 1 lists APPROVED quotations; step 2 asks for a percent and
 * sends POST /invoice/from-quotation/:id (see Actions), then goes to the new invoice.
 */
const meta: Meta<Args> = {
  title: "Screens/Invoices/From quotation",
  render: ({ step }) => (step.startsWith("1") ? <QuotationPicker /> : <FromQuotation quotationId="q-story" />),
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/invoices/from-quotation" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      const doc = buildQuotation({ ...a, status: "APPROVED", owner: "me", notes: "", rejectReason: "" });
      const approved = quotationRows(a.rows, a.role).filter((q) => q.status === "APPROVED");
      return [
        get("/quotation/q-story", replyFor(a.state, doc, doc, "Quotation not found")),
        a.state === "data" ? list("/quotation", approved) : list("/quotation", replyFor(a.state, null)),
        ...documentRoutes("/invoice", [], a.createOutcome).filter((r) => r.method === "POST"),
      ];
    },
  },
  args: {
    step: "1: pick a quotation",
    role: "USER",
    state: "data",
    rows: asRows(quotations).map((r, i) => ({ ...r, status: i < 3 ? "APPROVED" : r.status })),
    customerName: "Green Leaf Co., Ltd.",
    items: editableLines,
    vatRate: "7.00",
    invoicedSubtotal: 27300,
    createOutcome: "succeeds",
  },
  argTypes: {
    step: { control: "inline-radio", options: ["1: pick a quotation", "2: how much"] },
    role: { control: "inline-radio", options: ["ADMIN", "USER"] },
    state: stateArg(["data", "loading", "error", "offline", "not found"]),
    rows: objectArg("Step 1: quotations (only APPROVED ones are listed; a USER sees their own)."),
    items: objectArg("Step 2: the quotation's lines."),
    invoicedSubtotal: { control: "number", description: "Step 2: subtotal already invoiced. Equal to the subtotal = nothing left." },
    createOutcome: outcomeArg,
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Pick: Story = { name: "Step 1: pick" };
export const PickNone: Story = { name: "Step 1: none approved", args: { rows: [] } };
export const PickLoading: Story = { name: "Step 1: loading", args: { state: "loading" } };
export const HowMuch: Story = { name: "Step 2: how much", args: { step: "2: how much" } };
export const HowMuchFirst: Story = { name: "Step 2: nothing invoiced yet", args: { step: "2: how much", invoicedSubtotal: 0 } };
export const FullyInvoiced: Story = { name: "Step 2: fully invoiced", args: { step: "2: how much", invoicedSubtotal: 1e9 } };
export const CreateFails: Story = { name: "Step 2: create fails (409)", args: { step: "2: how much", createOutcome: "fails (409)" } };
export const HowMuchNotFound: Story = { name: "Step 2: not found", args: { step: "2: how much", state: "not found" } };
