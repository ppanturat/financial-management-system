import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ReceiptList } from "@/components/receipt/receipt-list";
import { documentRoutes, list, replyFor, roleArg, stateArg, type LoadState, type Role } from "../../.storybook/mocks/api";
import { objectArg } from "../../.storybook/mocks/args";
import { asRows, receiptRows, receipts, type RowArg } from "../../.storybook/mocks/data";

type Args = { role: Role; state: LoadState; rows: RowArg[] };

/** Filter, search and paging send requests to the mock API. A USER only gets their own rows (Ben Sales). */
const meta: Meta<Args> = {
  title: "Screens/Receipts/List",
  render: () => <ReceiptList />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/receipts" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      return a.state === "data" ? documentRoutes("/receipt", receiptRows(a.rows, a.role)) : [list("/receipt", replyFor(a.state, null))];
    },
  },
  args: { role: "ADMIN", state: "data", rows: asRows(receipts) },
  argTypes: {
    role: roleArg,
    state: stateArg(["data", "loading", "error", "offline"]),
    rows: objectArg("All receipts: number, status, customer, total (the amount), owner (a user's name)."),
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Admin: Story = {};
export const User: Story = { args: { role: "USER" } };
export const Empty: Story = { args: { rows: [] } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "offline" } };
