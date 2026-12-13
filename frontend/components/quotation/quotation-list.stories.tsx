import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { QuotationList } from "@/components/quotation/quotation-list";
import { documentRoutes, list, replyFor, roleArg, stateArg, type LoadState, type Role } from "../../.storybook/mocks/api";
import { objectArg } from "../../.storybook/mocks/args";
import { asRows, quotationRows, quotations, type RowArg } from "../../.storybook/mocks/data";

type Args = { role: Role; state: LoadState; rows: RowArg[] };

/**
 * The status filter, search and paging send real requests to the mock API (see Actions).
 * `rows` is everything in the database; a USER only gets the rows they own (Ben Sales).
 */
const meta: Meta<Args> = {
  title: "Screens/Quotations/List",
  render: () => <QuotationList />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/quotations" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      const rows = quotationRows(a.rows, a.role);
      return a.state === "data" ? documentRoutes("/quotation", rows) : [list("/quotation", replyFor(a.state, null))];
    },
  },
  args: { role: "ADMIN", state: "data", rows: asRows(quotations) },
  argTypes: {
    role: roleArg,
    state: { ...stateArg(["data", "loading", "error", "offline"]), description: 'For an empty list, set rows to [] (or role USER with no rows of "Ben Sales").' },
    rows: objectArg("All quotations: number, status, customer, total, owner (a user's name)."),
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Admin: Story = { name: "Admin (everyone's)" };
export const User: Story = { name: "User (own only)", args: { role: "USER" } };
export const Empty: Story = { args: { rows: [] } };
export const ManyPages: Story = {
  name: "Many pages",
  args: {
    rows: Array.from({ length: 45 }, (_, i) => ({
      number: `Q-20261201-${String(i + 1).padStart(4, "0")}`,
      status: (["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"] as const)[i % 4],
      customerName: `Customer ${i + 1}`,
      total: (1070 * (i + 1)).toFixed(2),
      owner: i % 2 ? "Ben Sales" : "Chai Accounts",
    })),
  },
};
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "offline" } };
