import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AppShell } from "@/components/app-shell";
import { PageTitle } from "@/components/page-title";
import { normalUser } from "../.storybook/mocks/data";

/**
 * The logged-in layout. `app: "shell"` (preview.tsx) wraps the story in RequireAuth, UnreadProvider
 * and AppShell, the same as app/(app)/layout.tsx; `unread` is what the mock API says for the bell.
 */
const meta: Meta<typeof AppShell> = {
  title: "Layout/App shell",
  component: AppShell,
  parameters: { layout: "fullscreen", app: "shell" },
  render: () => (
    <div className="flex flex-col gap-2">
      <PageTitle>Dashboard</PageTitle>
      <p className="text-sm text-muted">Page content goes here.</p>
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof AppShell>;

export const Admin: Story = { name: "Admin, bell 0 unread", parameters: { unread: 0 } };
export const ThreeUnread: Story = { name: "Bell, 3 unread", parameters: { unread: 3 } };
export const ManyUnread: Story = { name: "Bell, 9+ unread", parameters: { unread: 12 } };
export const User: Story = { name: "User (no admin menu)", parameters: { user: normalUser, unread: 1 } };

/** DESIGN.md: Sign out turns red on hover, keyboard focus and press. */
export const SignOutHover: Story = {
  name: "Sign out, hover",
  parameters: { pseudo: { hover: ["aside button"] } },
};

export const ActivePage: Story = {
  name: "Active page: Quotations",
  parameters: { nextjs: { navigation: { pathname: "/quotations/q-1" } } },
};

export const Mobile: Story = {
  name: "Mobile tab bar",
  parameters: { unread: 3 },
  globals: { viewport: { value: "mobile2", isRotated: false } },
};
