import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { InvoiceList } from "@/components/invoice/invoice-list";
import { documentRoutes, list, replyFor, roleArg, stateArg, type LoadState, type Role } from "../../.storybook/mocks/api";
import { objectArg } from "../../.storybook/mocks/args";
import { asRows, invoiceRows, invoices, type RowArg } from "../../.storybook/mocks/data";

type Args = { role: Role; state: LoadState; rows: RowArg[] };

/** Filter, search and paging send requests to the mock API. A USER only gets their own rows (Ben Sales). */
const meta: Meta<Args> = {
  title: "Screens/Invoices/List",
  render: () => <InvoiceList />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/invoices" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      return a.state === "data" ? documentRoutes("/invoice", invoiceRows(a.rows, a.role)) : [list("/invoice", replyFor(a.state, null))];
    },
  },
  args: { role: "ADMIN", state: "data", rows: asRows(invoices) },
  argTypes: {
    role: roleArg,
    state: stateArg(["data", "loading", "error", "offline"]),
    rows: objectArg("All invoices: number, status, customer, total, owner (a user's name)."),
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Admin: Story = { name: "Admin (everyone's)" };
export const User: Story = { name: "User (own only)", args: { role: "USER" } };
export const Empty: Story = { args: { rows: [] } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "offline" } };
