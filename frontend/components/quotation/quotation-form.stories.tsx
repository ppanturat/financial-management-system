import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { QuotationEdit } from "@/components/quotation/quotation-edit";
import { QuotationForm } from "@/components/quotation/quotation-form";
import { documentRoutes, get, outcomeArg, replyFor, roleArg, stateArg, type LoadState, type Outcome } from "../../.storybook/mocks/api";
import { objectArg, ownerArg, statusArg } from "../../.storybook/mocks/args";
import { buildQuotation, editableLines, type QuotationArgs } from "../../.storybook/mocks/data";

type Args = QuotationArgs & { mode: "new" | "edit"; state: LoadState; saveOutcome: Outcome };

/**
 * New: an empty form. Edit: QuotationEdit loads the quotation built from the controls, and only shows the
 * form if the logged-in user may edit it. Save sends POST or PUT to the mock API (see Actions);
 * `saveOutcome` decides the answer. A saved form goes to the detail page (logged as router push).
 */
const meta: Meta<Args> = {
  title: "Screens/Quotations/Form",
  render: ({ mode }) => (mode === "new" ? <QuotationForm /> : <QuotationEdit id="q-story" />),
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/quotations/new" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      const doc = buildQuotation(a);
      return [get("/quotation/q-story", replyFor(a.state, doc, doc, "Quotation not found")), ...documentRoutes("/quotation", [doc], a.saveOutcome)];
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
    notes: "",
    rejectReason: "Hosting price is out of date",
    invoicedSubtotal: 0,
  },
  argTypes: {
    mode: { control: "inline-radio", options: ["new", "edit"] },
    role: roleArg,
    state: { ...stateArg(["data", "loading", "error", "not found"]), description: "Edit only: the answer to GET /quotation/:id." },
    saveOutcome: outcomeArg,
    status: { ...statusArg, description: "Edit only." },
    owner: { ...ownerArg, description: "Edit only." },
    items: objectArg("Edit only: the saved lines."),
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
export const EditRejected: Story = { name: "Edit a rejected one", args: { mode: "edit", status: "REJECTED" } };
export const EditLocked: Story = { name: "Edit not allowed (approved)", args: { mode: "edit", status: "APPROVED" } };
export const EditNotOwner: Story = { name: "Edit not allowed (not the owner)", args: { mode: "edit", role: "ADMIN", owner: "someone else" } };
export const EditLoading: Story = { name: "Edit, loading", args: { mode: "edit", state: "loading" } };
