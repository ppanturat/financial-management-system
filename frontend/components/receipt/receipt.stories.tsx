import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ReceiptDetail } from "@/components/receipt/receipt-detail";
import { ReceiptEdit, ReceiptNew } from "@/components/receipt/receipt-form-pages";
import { ReceiptList } from "@/components/receipt/receipt-list";
import { LOADING, OFFLINE, documentRoutes, fail, list } from "../../.storybook/mocks/api";
import { invoice, invoices, normalUser, receipts } from "../../.storybook/mocks/data";

const api = [...documentRoutes("/receipt", receipts), ...documentRoutes("/invoice", invoices)];
const [approved, submitted, draft, rejected] = receipts;

const meta: Meta = {
  title: "Screens/Receipts",
  parameters: { layout: "fullscreen", app: "shell", nextjs: { navigation: { pathname: "/receipts" } }, api },
};
export default meta;

type Story = StoryObj;

// ---------- List ----------

export const ListAdmin: Story = { name: "List, admin", render: () => <ReceiptList /> };
export const ListUser: Story = { name: "List, user", render: () => <ReceiptList />, parameters: { user: normalUser } };
export const ListEmpty: Story = { name: "List, empty", render: () => <ReceiptList />, parameters: { api: [list("/receipt", [])] } };
export const ListLoading: Story = { name: "List, loading", render: () => <ReceiptList />, parameters: { api: [list("/receipt", LOADING)] } };
export const ListError: Story = { name: "List, error", render: () => <ReceiptList />, parameters: { api: [list("/receipt", OFFLINE)] } };

// ---------- Detail ----------

const detail = (id: string) =>
  function Detail() {
    return <ReceiptDetail id={id} />;
  };
const at = (id: string) => ({ nextjs: { navigation: { pathname: `/receipts/${id}` } } });

export const DetailApproved: Story = { name: "Detail, approved", render: detail(approved.id), parameters: { user: normalUser, ...at(approved.id) } };
export const DetailDraftOwner: Story = { name: "Detail, draft (owner)", render: detail(draft.id), parameters: { user: normalUser, ...at(draft.id) } };
export const DetailSubmittedAdmin: Story = {
  name: "Detail, submitted (admin: approve / reject)",
  render: detail(submitted.id),
  parameters: at(submitted.id),
};
export const DetailRejected: Story = { name: "Detail, rejected (owner)", render: detail(rejected.id), parameters: { user: normalUser, ...at(rejected.id) } };
export const DetailNotFound: Story = { name: "Detail, not found", render: detail("missing"), parameters: at("missing") };
export const DetailLoading: Story = {
  name: "Detail, loading",
  render: detail(approved.id),
  parameters: { api: [{ method: "GET", path: /^\/receipt\//, reply: LOADING }] },
};
export const DetailError: Story = {
  name: "Detail, error",
  render: detail(approved.id),
  parameters: { api: [{ method: "GET", path: /^\/receipt\//, reply: fail(500, "Internal server error") }] },
};

// ---------- Form ----------

const query = (invoiceId?: string) => ({
  nextjs: { navigation: { pathname: "/receipts/new", query: invoiceId ? { invoiceId } : {} } },
});

export const FormNew: Story = {
  name: "Form, new (record payment)",
  render: () => <ReceiptNew />,
  parameters: { user: normalUser, ...query(invoice.id) },
};
export const FormNoInvoice: Story = { name: "Form, no invoice chosen", render: () => <ReceiptNew />, parameters: query() };
export const FormInvoiceNotApproved: Story = {
  name: "Form, invoice not approved",
  render: () => <ReceiptNew />,
  parameters: { user: normalUser, ...query(invoices[2].id) },
};
export const FormEdit: Story = { name: "Form, edit a draft", render: () => <ReceiptEdit id={draft.id} />, parameters: { user: normalUser } };
export const FormEditLocked: Story = {
  name: "Form, edit not allowed (approved)",
  render: () => <ReceiptEdit id={approved.id} />,
  parameters: { user: normalUser },
};
export const FormErrors: Story = {
  name: "Form, validation errors",
  render: () => <ReceiptNew />,
  parameters: { user: normalUser, ...query(invoice.id) },
  play: async ({ canvas, userEvent }) => {
    const amount = await canvas.findByLabelText(/Amount/);
    await userEvent.clear(amount);
    await userEvent.click(await canvas.findByRole("button", { name: "Save draft" }));
  },
};
