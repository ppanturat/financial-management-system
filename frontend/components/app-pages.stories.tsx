import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import NotFound from "@/app/not-found";
import Home from "@/app/page";
import { AdminOnly } from "@/components/admin-only";
import { PageTitle } from "@/components/page-title";
import { LOADING, OFFLINE, fail } from "../.storybook/mocks/api";
import { normalUser } from "../.storybook/mocks/data";

/** The pages around the screens: the start page, 404, and what RequireAuth and AdminOnly show. */
const meta: Meta = {
  title: "Screens/App pages",
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj;

const refresh = (reply: Parameters<typeof fail>[0] | typeof OFFLINE | typeof LOADING) => ({
  api: [{ method: "POST" as const, path: "/auth/refresh", reply: typeof reply === "number" ? fail(reply, "Server error") : reply }],
});

// ---------- Start page (app/page.tsx) ----------

export const StartLoading: Story = {
  name: "Start page, checking the session",
  render: () => <Home />,
  parameters: { nextjs: { navigation: { pathname: "/" } }, ...refresh(LOADING) },
};
export const StartServerError: Story = {
  name: "Start page, session check fails (server)",
  render: () => <Home />,
  parameters: { nextjs: { navigation: { pathname: "/" } }, ...refresh(503) },
};
export const StartOffline: Story = {
  name: "Start page, session check fails (offline)",
  render: () => <Home />,
  parameters: { nextjs: { navigation: { pathname: "/" } }, ...refresh(OFFLINE) },
};

// ---------- 404 (app/not-found.tsx) ----------

export const PageNotFound: Story = { name: "Page not found", render: () => <NotFound /> };

// ---------- Logged-in layout while the session is checked ----------

const page = () => <PageTitle>Dashboard</PageTitle>;

export const ShellLoading: Story = {
  name: "Logged-in page, checking the session",
  render: page,
  parameters: { app: "shell", ...refresh(LOADING) },
};
export const ShellError: Story = {
  name: "Logged-in page, session check fails",
  render: page,
  parameters: { app: "shell", ...refresh(500) },
};
export const ShellLoggedOut: Story = {
  name: "Logged-in page, logged out (goes to /login)",
  render: page,
  parameters: { app: "shell", user: null },
};

// ---------- AdminOnly ----------

export const AdminOnlyUser: Story = {
  name: "Admin page, opened by a user",
  render: () => (
    <AdminOnly>
      <PageTitle>Users</PageTitle>
    </AdminOnly>
  ),
  parameters: { app: "shell", user: normalUser },
};
