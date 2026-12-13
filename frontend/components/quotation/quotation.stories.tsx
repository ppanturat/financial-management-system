import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { QuotationDetail } from "@/components/quotation/quotation-detail";
import { QuotationEdit } from "@/components/quotation/quotation-edit";
import { QuotationForm } from "@/components/quotation/quotation-form";
import { QuotationList } from "@/components/quotation/quotation-list";
import { LOADING, OFFLINE, documentRoutes, fail, list } from "../../.storybook/mocks/api";
import { normalUser, quotations } from "../../.storybook/mocks/data";

const api = documentRoutes("/quotation", quotations);
const mine = quotations.filter((q) => q.createdBy.id === normalUser.id);
const [approved, submitted, draft, rejected] = quotations;

const meta: Meta = {
  title: "Screens/Quotations",
  parameters: { layout: "fullscreen", app: "shell", nextjs: { navigation: { pathname: "/quotations" } }, api },
};
export default meta;

type Story = StoryObj;

// ---------- List ----------

export const ListAdmin: Story = { name: "List, admin (everyone's)", render: () => <QuotationList /> };
export const ListUser: Story = {
  name: "List, user (own only)",
  render: () => <QuotationList />,
  parameters: { user: normalUser, api: documentRoutes("/quotation", mine) },
};
export const ListEmpty: Story = { name: "List, empty", render: () => <QuotationList />, parameters: { api: [list("/quotation", [])] } };
export const ListLoading: Story = { name: "List, loading", render: () => <QuotationList />, parameters: { api: [list("/quotation", LOADING)] } };
export const ListError: Story = {
  name: "List, error",
  render: () => <QuotationList />,
  parameters: { api: [list("/quotation", OFFLINE)] },
};

// ---------- Detail ----------

const detail = (id: string) =>
  function Detail() {
    return <QuotationDetail id={id} />;
  };
const at = (id: string) => ({ nextjs: { navigation: { pathname: `/quotations/${id}` } } });

export const DetailDraftOwner: Story = {
  name: "Detail, draft (owner)",
  render: detail(draft.id),
  parameters: { user: normalUser, ...at(draft.id) },
};
export const DetailDraftAdmin: Story = { name: "Detail, draft (admin, not owner)", render: detail(draft.id), parameters: at(draft.id) };
export const DetailSubmittedAdmin: Story = {
  name: "Detail, submitted (admin: approve / reject)",
  render: detail(submitted.id),
  parameters: at(submitted.id),
};
export const DetailSubmittedOwner: Story = {
  name: "Detail, submitted (owner, locked)",
  render: detail(submitted.id),
  parameters: { user: normalUser, ...at(submitted.id) },
};
export const DetailApproved: Story = {
  name: "Detail, approved (partly invoiced)",
  render: detail(approved.id),
  parameters: { user: normalUser, ...at(approved.id) },
};
export const DetailRejected: Story = {
  name: "Detail, rejected (owner)",
  render: detail(rejected.id),
  parameters: { user: normalUser, ...at(rejected.id) },
};
export const DetailNotFound: Story = { name: "Detail, not found", render: detail("missing"), parameters: at("missing") };
export const DetailLoading: Story = {
  name: "Detail, loading",
  render: detail(draft.id),
  parameters: { ...at(draft.id), api: [{ method: "GET", path: /^\/quotation\//, reply: LOADING }] },
};
export const DetailError: Story = {
  name: "Detail, error",
  render: detail(draft.id),
  parameters: { ...at(draft.id), api: [{ method: "GET", path: /^\/quotation\//, reply: fail(500, "Internal server error") }] },
};

// ---------- Form ----------

export const FormNew: Story = {
  name: "Form, new",
  render: () => <QuotationForm />,
  parameters: { user: normalUser, nextjs: { navigation: { pathname: "/quotations/new" } } },
};
export const FormEdit: Story = {
  name: "Form, edit a draft",
  render: () => <QuotationEdit id={draft.id} />,
  parameters: { user: normalUser, nextjs: { navigation: { pathname: `/quotations/${draft.id}/edit` } } },
};
export const FormEditRejected: Story = {
  name: "Form, edit a rejected one",
  render: () => <QuotationEdit id={rejected.id} />,
  parameters: { user: normalUser },
};
export const FormEditLocked: Story = {
  name: "Form, edit not allowed (approved)",
  render: () => <QuotationEdit id={approved.id} />,
  parameters: { user: normalUser },
};
export const FormErrors: Story = {
  name: "Form, validation errors",
  render: () => <QuotationForm />,
  parameters: { user: normalUser },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Save draft" }));
  },
};
