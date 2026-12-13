import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import ProfilePage from "@/app/(app)/settings/profile/page";
import { ok, outcomeArg, outcomeReply, roleArg, type Outcome, type Role } from "../../.storybook/mocks/api";

type Args = {
  role: Role;
  userName: string;
  email: string;
  lineLinked: boolean;
  linkCode: string;
  addFriendUrl: string;
  linkOutcome: Outcome;
  unlinkOutcome: Outcome;
};

/**
 * app/(app)/settings/profile/page.tsx with the LINE card. Link LINE sends POST /line/link-code; while the
 * code shows, the page asks GET /auth/me every 3 s (see Actions). Unlink sends DELETE /line/link.
 */
const meta: Meta<Args> = {
  title: "Screens/Settings/Profile",
  render: () => <ProfilePage />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/settings/profile" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      const me = {
        id: a.role === "ADMIN" ? "u-admin" : "u-user",
        name: a.userName,
        email: a.email,
        role: a.role === "ADMIN" ? "ADMIN" : "USER",
        isActive: true,
        lineLinked: a.lineLinked,
      };
      return [
        // The user from the controls, for the session and for GET /auth/me.
        { method: "POST", path: "/auth/refresh", reply: a.role === "LOGGED_OUT" ? { status: 401 } : ok({ accessToken: "storybook", user: me }) },
        { method: "GET", path: "/auth/me", reply: ok(me) },
        {
          method: "POST",
          path: "/line/link-code",
          reply: outcomeReply(a.linkOutcome, () =>
            ok({ code: a.linkCode, expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(), addFriendUrl: a.addFriendUrl }),
          ),
        },
        { method: "DELETE", path: "/line/link", reply: outcomeReply(a.unlinkOutcome, () => ok()) },
      ];
    },
  },
  args: {
    role: "USER",
    userName: "Ben Sales",
    email: "ben@example.com",
    lineLinked: false,
    linkCode: "K7Q2XD",
    addFriendUrl: "https://line.me/R/ti/p/@example",
    linkOutcome: "succeeds",
    unlinkOutcome: "succeeds",
  },
  argTypes: {
    role: roleArg,
    addFriendUrl: { control: "text", description: 'Empty = the backend has no LINE_ADD_FRIEND_URL.' },
    linkOutcome: outcomeArg,
    unlinkOutcome: outcomeArg,
  },
};
export default meta;

type Story = StoryObj<Args>;

export const NotLinked: Story = { name: "LINE not linked" };
export const Linked: Story = { name: "LINE linked (admin)", args: { role: "ADMIN", userName: "Anna Admin", email: "anna@example.com", lineLinked: true } };
export const CodeShown: Story = {
  name: "Link code shown",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Link LINE" }));
    await canvas.findByText(args.linkCode);
  },
};
export const CodeFails: Story = {
  name: "Link code fails",
  args: { linkOutcome: "fails (500)" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Link LINE" }));
    await canvas.findByRole("alert");
  },
};
