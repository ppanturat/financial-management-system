import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import NotFound from "@/app/not-found";
import Home from "@/app/page";
import { AdminOnly } from "@/components/admin-only";
import { PageTitle } from "@/components/page-title";
import { adminUser, normalUser } from "../.storybook/mocks/data";
import { LOADING, OFFLINE, fail, ok, type MockReply } from "../.storybook/mocks/api";
import { pathnameArg } from "../.storybook/mocks/args";

type Args = {
  page: "start page (/)" | "logged-in page" | "admin-only page" | "not found (404)";
  /** What the session check (POST /auth/refresh) answers. */
  session: "admin" | "user" | "logged out" | "checking" | "server error" | "offline";
  pageTitle: string;
  /** The current URL: the active menu item of the logged-in pages. */
  pathname: string;
};

const sessions: Record<Args["session"], MockReply> = {
  admin: ok({ accessToken: "storybook", user: adminUser }),
  user: ok({ accessToken: "storybook", user: normalUser }),
  "logged out": fail(401, "Unauthorized"),
  checking: LOADING,
  "server error": fail(503, "Service unavailable"),
  offline: OFFLINE,
};

function Page({ page, pageTitle }: Args) {
  switch (page) {
    case "start page (/)":
      return <Home />;
    case "not found (404)":
      return <NotFound />;
    case "admin-only page":
      return (
        <AdminOnly>
          <PageTitle>{pageTitle}</PageTitle>
        </AdminOnly>
      );
    default:
      return <PageTitle>{pageTitle}</PageTitle>;
  }
}

/** What the real app does next, which Storybook can't show: it never navigates. */
function noteFor({ page, session }: Args): string | null {
  if (page === "not found (404)") return null;
  if (session === "checking") return 'the session check (POST /auth/refresh) never answers here, so the page stays on "Loading...".';
  if (session === "logged out") return 'logged out, so the app goes to /login (useRouter().replace in Actions). Storybook stays on "Loading...".';
  if (page === "start page (/)" && (session === "admin" || session === "user"))
    return 'logged in, so the app goes to /dashboard (useRouter().replace in Actions). Storybook stays on "Loading...".';
  return null;
}

/**
 * The pages around the screens: the start page, 404, and what RequireAuth and AdminOnly show while
 * the session is checked. Redirects (to /dashboard or /login) show as useRouter().replace in Actions.
 */
const meta: Meta<Args> = {
  title: "Screens/App pages",
  render: (args) => <Page {...args} />,
  parameters: {
    layout: "fullscreen",
    note: (args: Record<string, unknown>) => noteFor(args as Args),
    api: (args: Record<string, unknown>) => [{ method: "POST", path: "/auth/refresh", reply: sessions[(args as Args).session] }],
  },
  args: { page: "start page (/)", session: "checking", pageTitle: "Dashboard", pathname: "/dashboard" },
  argTypes: {
    page: { control: "select", options: ["start page (/)", "logged-in page", "admin-only page", "not found (404)"] },
    session: { control: "select", options: Object.keys(sessions) },
    pathname: pathnameArg,
  },
};
export default meta;

type Story = StoryObj<Args>;

// The logged-in and admin-only pages sit inside the app shell (RequireAuth), like app/(app)/layout.tsx.
const inShell = { parameters: { app: "shell" } };

export const StartChecking: Story = { name: "Start page, checking the session" };
export const StartLoggedIn: Story = { name: "Start page, logged in (goes to /dashboard)", args: { session: "admin" } };
export const StartLoggedOut: Story = { name: "Start page, logged out (goes to /login)", args: { session: "logged out" } };
export const StartServerError: Story = { name: "Start page, session check fails (server)", args: { session: "server error" } };
export const StartOffline: Story = { name: "Start page, session check fails (offline)", args: { session: "offline" } };
export const PageNotFound: Story = { name: "Page not found", args: { page: "not found (404)" } };
export const ShellChecking: Story = { name: "Logged-in page, checking the session", args: { page: "logged-in page" }, ...inShell };
export const ShellError: Story = { name: "Logged-in page, session check fails", args: { page: "logged-in page", session: "server error" }, ...inShell };
export const ShellLoggedOut: Story = { name: "Logged-in page, logged out (goes to /login)", args: { page: "logged-in page", session: "logged out" }, ...inShell };
export const AdminOnlyUser: Story = {
  name: "Admin page, opened by a user",
  args: { page: "admin-only page", session: "user", pageTitle: "Users", pathname: "/admin/users" },
  ...inShell,
};
export const AdminOnlyAdmin: Story = {
  name: "Admin page, opened by an admin",
  args: { page: "admin-only page", session: "admin", pageTitle: "Users", pathname: "/admin/users" },
  ...inShell,
};
