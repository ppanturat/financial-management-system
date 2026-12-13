import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PageTitle } from "@/components/page-title";
import { roleArg, type Role } from "../.storybook/mocks/api";
import { pathnameArg } from "../.storybook/mocks/args";

type Args = { role: Role; userName: string; unread: number; pathname: string; pageTitle: string };

/**
 * The logged-in layout, as app/(app)/layout.tsx renders it. Sign out logs "API POST /auth/logout"
 * and "useRouter().replace /login"; every menu link logs "next/link::Link" with its URL.
 */
const meta: Meta<Args> = {
  title: "Layout/App shell",
  parameters: { layout: "fullscreen", app: "shell" },
  render: ({ pageTitle }) => (
    <div className="flex flex-col gap-2">
      <PageTitle>{pageTitle}</PageTitle>
      <p className="text-sm text-muted">Page content goes here.</p>
    </div>
  ),
  args: { role: "ADMIN", userName: "Anna Admin", unread: 0, pathname: "/dashboard", pageTitle: "Dashboard" },
  argTypes: {
    role: roleArg,
    unread: { control: { type: "range", min: 0, max: 30 }, description: "The bell count (9+ above 9)." },
    pathname: pathnameArg,
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Admin: Story = { name: "Admin, bell 0 unread" };
export const ThreeUnread: Story = { name: "Bell, 3 unread", args: { unread: 3 } };
export const ManyUnread: Story = { name: "Bell, 9+ unread", args: { unread: 12 } };
export const User: Story = { name: "User (no admin menu)", args: { role: "USER", userName: "Ben Sales", unread: 1 } };

/** DESIGN.md: Sign out turns red on hover, keyboard focus and press. */
export const SignOutHover: Story = { name: "Sign out, hover", parameters: { pseudo: { hover: ["aside button"] } } };

export const ActivePage: Story = {
  name: "Active page: Quotations",
  args: { pathname: "/quotations/q-1", pageTitle: "Q-20261210-0001" },
};

export const Mobile: Story = {
  name: "Mobile tab bar",
  args: { unread: 3 },
  globals: { viewport: { value: "mobile2", isRotated: false } },
};
