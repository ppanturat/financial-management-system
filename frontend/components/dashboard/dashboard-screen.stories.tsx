import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DashboardScreen } from "@/components/dashboard/dashboard-screen";
import { LOADING, fail, get, notificationRoutes, ok, OFFLINE } from "../../.storybook/mocks/api";
import { dashboard, emptyDashboard, normalUser, notifications, userDashboard } from "../../.storybook/mocks/data";

/** Stat tiles, the 6-month bar chart, status counts, waiting list and latest notifications. */
const meta: Meta<typeof DashboardScreen> = {
  title: "Screens/Dashboard",
  component: DashboardScreen,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    unread: 2,
    api: [get("/dashboard", ok(dashboard)), ...notificationRoutes(notifications)],
  },
};
export default meta;

type Story = StoryObj<typeof DashboardScreen>;

export const Admin: Story = {};

export const User: Story = {
  name: "User (no approval list)",
  parameters: { user: normalUser, api: [get("/dashboard", ok(userDashboard)), ...notificationRoutes(notifications)] },
};

export const Empty: Story = {
  name: "Empty (new company)",
  parameters: { unread: 0, api: [get("/dashboard", ok(emptyDashboard)), ...notificationRoutes([])] },
};

export const Loading: Story = {
  parameters: { api: [get("/dashboard", LOADING), ...notificationRoutes(notifications)] },
};

export const ServerError: Story = {
  name: "Error (server)",
  parameters: { api: [get("/dashboard", fail(500, "Internal server error")), ...notificationRoutes(notifications)] },
};

export const Offline: Story = {
  name: "Error (offline)",
  parameters: { api: [get("/dashboard", OFFLINE), ...notificationRoutes(notifications)] },
};
