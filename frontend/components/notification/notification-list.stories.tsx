import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { NotificationList } from "@/components/notification/notification-list";
import { LOADING, fail, notificationRoutes } from "../../.storybook/mocks/api";
import { normalUser, notifications } from "../../.storybook/mocks/data";

const meta: Meta<typeof NotificationList> = {
  title: "Screens/Notifications",
  component: NotificationList,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/notifications" } },
    unread: 2,
    api: notificationRoutes(notifications),
  },
};
export default meta;

type Story = StoryObj<typeof NotificationList>;

export const WithData: Story = {};

export const User: Story = { parameters: { user: normalUser } };

export const AllRead: Story = {
  name: "All read",
  parameters: { unread: 0, api: notificationRoutes(notifications.map((n) => ({ ...n, readAt: n.createdAt }))) },
};

export const Empty: Story = { parameters: { unread: 0, api: notificationRoutes([]) } };

export const Loading: Story = {
  parameters: { api: [{ method: "GET", path: /^\/notifications\?/, reply: LOADING }] },
};

export const Error: Story = {
  parameters: { api: [{ method: "GET", path: /^\/notifications/, reply: fail(500, "Internal server error") }] },
};
