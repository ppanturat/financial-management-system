import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import ActivityLogsPage from "@/app/(app)/admin/activity-logs/page";
import type { User } from "@/lib/api";
import type { ActivityLog } from "@/lib/activity-logs-api";
import { list, replyFor, roleArg, stateArg, type LoadState, type Role } from "../../.storybook/mocks/api";
import { objectArg } from "../../.storybook/mocks/args";
import { activityLogs, users } from "../../.storybook/mocks/data";

type Args = { role: Role; state: LoadState; logs: ActivityLog[]; users: User[] };

/** app/(app)/admin/activity-logs/page.tsx. Every filter change sends a new request (see Actions). */
const meta: Meta<Args> = {
  title: "Screens/Activity logs",
  render: () => <ActivityLogsPage />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/admin/activity-logs" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      return [list("/users", a.users), list("/activity-logs", a.state === "data" ? a.logs : replyFor(a.state, null))];
    },
  },
  args: { role: "ADMIN", state: "data", logs: activityLogs, users },
  argTypes: {
    role: roleArg,
    state: stateArg(["data", "loading", "error", "offline"]),
    logs: objectArg("The log rows: action, docType, docNumber, actor, details, createdAt."),
    users: objectArg("The people in the 'Who' filter."),
  },
};
export default meta;

type Story = StoryObj<Args>;

export const WithData: Story = {};
export const Empty: Story = { args: { logs: [] } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };
export const NotAdmin: Story = { name: "User (admin only)", args: { role: "USER" } };
