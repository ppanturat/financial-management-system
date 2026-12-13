import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { NotificationList } from "@/components/notification/notification-list";
import type { AppNotification } from "@/lib/notification-api";
import { notificationRoutes, roleArg, stateArg, type LoadState, type Role } from "../../.storybook/mocks/api";
import { objectArg } from "../../.storybook/mocks/args";
import { notifications } from "../../.storybook/mocks/data";

type Args = { role: Role; state: LoadState; notifications: AppNotification[] };

/**
 * Mark read and Mark all as read log "API PUT /notifications/…" in Actions; opening one logs the link.
 * The bell and the tab counts come from `notifications` (readAt null = unread).
 */
const meta: Meta<Args> = {
  title: "Screens/Notifications",
  render: () => <NotificationList />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/notifications" } },
    api: (args: Record<string, unknown>) => notificationRoutes((args as Args).notifications, (args as Args).state),
  },
  args: { role: "ADMIN", state: "data", notifications },
  argTypes: {
    role: roleArg,
    state: stateArg(),
    notifications: objectArg("The notifications. Set readAt to null to make one unread."),
  },
};
export default meta;

type Story = StoryObj<Args>;

export const WithData: Story = {};
export const User: Story = { args: { role: "USER" } };
export const AllRead: Story = {
  name: "All read",
  args: { notifications: notifications.map((n) => ({ ...n, readAt: n.createdAt })) },
};
export const Empty: Story = { args: { state: "empty" } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };
