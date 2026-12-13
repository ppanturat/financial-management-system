import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DashboardScreen } from "@/components/dashboard/dashboard-screen";
import type { Dashboard, DashboardMonth, WaitingDocument } from "@/lib/dashboard-api";
import type { AppNotification } from "@/lib/notification-api";
import { get, notificationRoutes, replyFor, roleArg, stateArg, type LoadState, type Role } from "../../.storybook/mocks/api";
import { objectArg } from "../../.storybook/mocks/args";
import { dashboard, emptyDashboard, notifications } from "../../.storybook/mocks/data";

type Args = {
  role: Role;
  state: LoadState;
  invoicedThisMonth: string;
  receivedThisMonth: string;
  unpaidBalance: string;
  pendingApprovals: number;
  monthly: DashboardMonth[];
  counts: Dashboard["counts"];
  waitingForApproval: WaitingDocument[];
  notificationsState: LoadState;
  notifications: AppNotification[];
};

function dashboardFrom(a: Args): Dashboard {
  return {
    counts: a.counts,
    pendingApprovals: a.pendingApprovals,
    thisMonth: { month: "2026-12", invoiced: a.invoicedThisMonth, received: a.receivedThisMonth },
    unpaidBalance: a.unpaidBalance,
    monthly: a.monthly,
    // GET /dashboard answers null for a USER.
    waitingForApproval: a.role === "ADMIN" ? a.waitingForApproval : null,
  };
}

/** Stat tiles, the 6-month bar chart, status counts, waiting list and latest notifications. */
const meta: Meta<Args> = {
  title: "Screens/Dashboard",
  render: () => <DashboardScreen />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      return [
        get("/dashboard", replyFor(a.state, dashboardFrom(a), { ...emptyDashboard, waitingForApproval: a.role === "ADMIN" ? [] : null })),
        ...notificationRoutes(a.notifications, a.notificationsState),
      ];
    },
  },
  args: {
    role: "ADMIN",
    state: "data",
    invoicedThisMonth: dashboard.thisMonth.invoiced,
    receivedThisMonth: dashboard.thisMonth.received,
    unpaidBalance: dashboard.unpaidBalance,
    pendingApprovals: dashboard.pendingApprovals,
    monthly: dashboard.monthly,
    counts: dashboard.counts,
    waitingForApproval: dashboard.waitingForApproval ?? [],
    notificationsState: "data",
    notifications,
  },
  argTypes: {
    role: roleArg,
    state: stateArg(),
    notificationsState: stateArg(),
    monthly: objectArg("The bar chart: 6 months, oldest first. Amounts are strings."),
    counts: objectArg("The status table."),
    waitingForApproval: objectArg("Admin only: the oldest SUBMITTED documents."),
    notifications: objectArg("Latest notifications (also the bell count)."),
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Admin: Story = {};
export const User: Story = { name: "User (no approval list)", args: { role: "USER", pendingApprovals: 2 } };
export const Empty: Story = { name: "Empty (new company)", args: { state: "empty", notificationsState: "empty" } };
export const ChartEmpty: Story = {
  name: "Chart with no sales",
  args: { monthly: emptyDashboard.monthly },
};
export const NothingWaiting: Story = { name: "Admin, nothing waiting", args: { waitingForApproval: [], pendingApprovals: 0 } };
export const Loading: Story = { args: { state: "loading" } };
export const ServerError: Story = { name: "Error (server)", args: { state: "error" } };
export const Offline: Story = { name: "Error (offline)", args: { state: "offline" } };
export const NotificationsError: Story = { name: "Latest notifications fail", args: { notificationsState: "error" } };
