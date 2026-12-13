import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FromQuotation } from "@/components/invoice/from-quotation";
import { InvoiceDetail } from "@/components/invoice/invoice-detail";
import { InvoiceEdit } from "@/components/invoice/invoice-edit";
import { InvoiceForm } from "@/components/invoice/invoice-form";
import { InvoiceList } from "@/components/invoice/invoice-list";
import { QuotationPicker } from "@/components/invoice/quotation-picker";
import { LOADING, OFFLINE, documentRoutes, fail, list } from "../../.storybook/mocks/api";
import { invoiceWith, invoices, normalUser, quotation, quotationWith, quotations, receipts } from "../../.storybook/mocks/data";

const api = [...documentRoutes("/invoice", invoices), ...documentRoutes("/receipt", receipts), ...documentRoutes("/quotation", quotations)];
const mine = invoices.filter((i) => i.createdBy.id === normalUser.id);
const [approved, submitted, draft, rejected] = invoices;
const paidInFull = invoiceWith({ id: "inv-9", number: "INV-20261201-0001", status: "APPROVED", paidAmount: approved.total, remainingAmount: "0.00" });

const meta: Meta = {
  title: "Screens/Invoices",
  parameters: { layout: "fullscreen", app: "shell", nextjs: { navigation: { pathname: "/invoices" } }, api },
};
export default meta;

type Story = StoryObj;

// ---------- List ----------

export const ListAdmin: Story = { name: "List, admin (everyone's)", render: () => <InvoiceList /> };
export const ListUser: Story = {
  name: "List, user (own only)",
  render: () => <InvoiceList />,
  parameters: { user: normalUser, api: documentRoutes("/invoice", mine) },
};
export const ListEmpty: Story = { name: "List, empty", render: () => <InvoiceList />, parameters: { api: [list("/invoice", [])] } };
export const ListLoading: Story = { name: "List, loading", render: () => <InvoiceList />, parameters: { api: [list("/invoice", LOADING)] } };
export const ListError: Story = { name: "List, error", render: () => <InvoiceList />, parameters: { api: [list("/invoice", OFFLINE)] } };

// ---------- Detail ----------

const detail = (id: string) =>
  function Detail() {
    return <InvoiceDetail id={id} />;
  };
const at = (id: string) => ({ nextjs: { navigation: { pathname: `/invoices/${id}` } } });

export const DetailApproved: Story = {
  name: "Detail, approved with payments",
  render: detail(approved.id),
  parameters: { user: normalUser, ...at(approved.id) },
};
export const DetailPaid: Story = {
  name: "Detail, paid in full",
  render: detail(paidInFull.id),
  parameters: {
    user: normalUser,
    ...at(paidInFull.id),
    api: [...documentRoutes("/invoice", [paidInFull]), list("/receipt", [])],
  },
};
export const DetailDraftOwner: Story = {
  name: "Detail, draft (owner)",
  render: detail(draft.id),
  parameters: { user: normalUser, ...at(draft.id) },
};
export const DetailSubmittedAdmin: Story = {
  name: "Detail, submitted (admin: approve / reject)",
  render: detail(submitted.id),
  parameters: at(submitted.id),
};
export const DetailRejected: Story = {
  name: "Detail, rejected (owner)",
  render: detail(rejected.id),
  parameters: { user: normalUser, ...at(rejected.id) },
};
export const DetailNotFound: Story = { name: "Detail, not found", render: detail("missing"), parameters: at("missing") };
export const DetailLoading: Story = {
  name: "Detail, loading",
  render: detail(approved.id),
  parameters: { api: [{ method: "GET", path: /^\/invoice\//, reply: LOADING }] },
};
export const DetailError: Story = {
  name: "Detail, error",
  render: detail(approved.id),
  parameters: { api: [{ method: "GET", path: /^\/invoice\//, reply: fail(500, "Internal server error") }] },
};

// ---------- Form ----------

export const FormNew: Story = {
  name: "Form, new",
  render: () => <InvoiceForm />,
  parameters: { user: normalUser, nextjs: { navigation: { pathname: "/invoices/new" } } },
};
export const FormEdit: Story = {
  name: "Form, edit a draft",
  render: () => <InvoiceEdit id={draft.id} />,
  parameters: { user: normalUser },
};
export const FormEditLocked: Story = {
  name: "Form, edit not allowed (approved)",
  render: () => <InvoiceEdit id={approved.id} />,
  parameters: { user: normalUser },
};
export const FormErrors: Story = {
  name: "Form, validation errors",
  render: () => <InvoiceForm />,
  parameters: { user: normalUser },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Save draft" }));
  },
};

// ---------- From quotation ----------

const approvedQuotations = quotations.filter((q) => q.status === "APPROVED");

export const PickQuotation: Story = {
  name: "From quotation, step 1: pick",
  render: () => <QuotationPicker />,
  parameters: {
    nextjs: { navigation: { pathname: "/invoices/from-quotation" } },
    api: [list("/quotation", [...approvedQuotations, quotationWith({ id: "q-6", number: "Q-20261205-0001", status: "APPROVED", customerName: "Siam Bakery" })])],
  },
};
export const PickQuotationEmpty: Story = {
  name: "From quotation, step 1: none approved",
  render: () => <QuotationPicker />,
  parameters: { api: [list("/quotation", [])] },
};
export const FromQuotationPercent: Story = {
  name: "From quotation, step 2: how much",
  render: () => <FromQuotation quotationId={quotation.id} />,
  parameters: { user: normalUser },
};
export const FromQuotationFull: Story = {
  name: "From quotation, step 2: fully invoiced",
  render: () => <FromQuotation quotationId="q-7" />,
  parameters: {
    api: documentRoutes("/quotation", [
      quotationWith({ id: "q-7", status: "APPROVED", invoicedSubtotal: quotation.subtotal, remainingSubtotal: "0.00" }),
    ]),
  },
};
