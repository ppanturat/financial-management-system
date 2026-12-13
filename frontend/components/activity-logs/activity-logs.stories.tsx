import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import ActivityLogsPage from "@/app/(app)/admin/activity-logs/page";
import { LOADING, fail, list } from "../../.storybook/mocks/api";
import { activityLogs, normalUser, users } from "../../.storybook/mocks/data";

const meta: Meta = {
  title: "Screens/Activity logs",
  render: () => <ActivityLogsPage />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/admin/activity-logs" } },
    api: [list("/users", users), list("/activity-logs", activityLogs)],
  },
};
export default meta;

type Story = StoryObj;

export const WithData: Story = {};
export const Empty: Story = { parameters: { api: [list("/users", users), list("/activity-logs", [])] } };
export const Loading: Story = { parameters: { api: [list("/users", users), list("/activity-logs", LOADING)] } };
export const Error: Story = {
  parameters: { api: [list("/users", users), list("/activity-logs", fail(500, "Internal server error"))] },
};
export const NotAdmin: Story = { name: "User (admin only)", parameters: { user: normalUser } };
