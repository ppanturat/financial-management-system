import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { InvoiceEdit } from "@/components/invoice/invoice-edit";
import { InvoiceForm } from "@/components/invoice/invoice-form";
import { documentRoutes, get, outcomeArg, replyFor, roleArg, stateArg, type LoadState, type Outcome } from "../../.storybook/mocks/api";
import { objectArg, ownerArg, statusArg } from "../../.storybook/mocks/args";
import { buildInvoice, editableLines, type InvoiceArgs } from "../../.storybook/mocks/data";

type Args = InvoiceArgs & { mode: "new" | "edit"; state: LoadState; saveOutcome: Outcome };

/** New invoice, or InvoiceEdit with the invoice built from the controls. Save goes to the mock API. */
const meta: Meta<Args> = {
  title: "Screens/Invoices/Form",
  render: ({ mode }) => (mode === "new" ? <InvoiceForm /> : <InvoiceEdit id="inv-story" />),
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/invoices/new" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      const { invoice } = buildInvoice(a);
      return [get("/invoice/inv-story", replyFor(a.state, invoice, invoice, "Invoice not found")), ...documentRoutes("/invoice", [invoice], a.saveOutcome)];
    },
  },
  args: {
    mode: "new",
    role: "USER",
    state: "data",
    saveOutcome: "succeeds",
    status: "DRAFT",
    owner: "me",
    customerName: "Siam Bakery",
    items: editableLines,
    vatRate: "7.00",
    paymentTerms: "30 days",
    dueDate: "2027-01-12",
    notes: "",
    rejectReason: "Wrong due date",
    fromQuotation: false,
    receipts: [],
  },
  argTypes: {
    mode: { control: "inline-radio", options: ["new", "edit"] },
    role: roleArg,
    state: { ...stateArg(["data", "loading", "error", "not found"]), description: "Edit only: the answer to GET /invoice/:id." },
    saveOutcome: outcomeArg,
    status: { ...statusArg, description: "Edit only." },
    owner: { ...ownerArg, description: "Edit only." },
    items: objectArg("Edit only: the saved lines."),
    receipts: { table: { disable: true } },
  },
};
export default meta;

type Story = StoryObj<Args>;

export const New: Story = {};
export const NewSaveFails: Story = { name: "New, save fails (400)", args: { saveOutcome: "fails (400)" } };
export const ValidationErrors: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Save draft" }));
  },
};
export const EditDraft: Story = { name: "Edit a draft", args: { mode: "edit" } };
export const EditLocked: Story = { name: "Edit not allowed (approved)", args: { mode: "edit", status: "APPROVED" } };
export const EditLoading: Story = { name: "Edit, loading", args: { mode: "edit", state: "loading" } };
