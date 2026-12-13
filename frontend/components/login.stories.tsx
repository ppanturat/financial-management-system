import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import LoginPage from "@/app/login/page";
import { LOADING, OFFLINE, fail, ok, type MockReply } from "../.storybook/mocks/api";
import { adminUser } from "../.storybook/mocks/data";

type Args = {
  /** What POST /auth/login answers. */
  outcome: "signs in (200)" | "wrong password (401)" | "account disabled (403)" | "bad email (400)" | "server error (500)" | "offline" | "never answers";
  /** Typed into the form by the play function of the stories that sign in. */
  email: string;
  password: string;
};

const replies: Record<Args["outcome"], MockReply> = {
  "signs in (200)": ok({ accessToken: "storybook", user: adminUser }),
  "wrong password (401)": fail(401, "Invalid email or password"),
  "account disabled (403)": fail(403, "Account is disabled"),
  "bad email (400)": fail(400, ["email must be an email"]),
  "server error (500)": fail(500, "Internal server error"),
  offline: OFFLINE,
  "never answers": LOADING,
};

/**
 * app/login/page.tsx, logged out. Sign in sends POST /auth/login to the mock API (see Actions); a
 * success logs useRouter().replace("/dashboard").
 */
const meta: Meta<Args> = {
  title: "Screens/Login",
  render: () => <LoginPage />,
  parameters: {
    layout: "fullscreen",
    user: null,
    nextjs: { navigation: { pathname: "/login" } },
    api: (args: Record<string, unknown>) => [{ method: "POST", path: "/auth/login", reply: replies[(args as Args).outcome] }],
  },
  args: { outcome: "wrong password (401)", email: "anna@example.com", password: "wrong-password" },
  argTypes: { outcome: { control: "select", options: Object.keys(replies) } },
};
export default meta;

type Story = StoryObj<Args>;

const fill: Story["play"] = async ({ canvas, userEvent, args }) => {
  await userEvent.type(await canvas.findByLabelText("Email"), args.email);
  await userEvent.type(canvas.getByLabelText("Password"), args.password);
};
const signIn: Story["play"] = async (ctx) => {
  await fill(ctx);
  await ctx.userEvent.click(ctx.canvas.getByRole("button", { name: "Sign in" }));
};

export const Empty: Story = { name: "Empty (button disabled)" };
export const Filled: Story = { play: fill };
export const SigningIn: Story = { name: "Signing in", args: { outcome: "never answers" }, play: signIn };
export const SignsIn: Story = { name: "Signs in (goes to /dashboard)", args: { outcome: "signs in (200)" }, play: signIn };
export const WrongPassword: Story = { name: "Error, wrong password (401)", play: signIn };
export const Disabled: Story = { name: "Error, account disabled (403)", args: { outcome: "account disabled (403)" }, play: signIn };
export const ServerError: Story = { name: "Error, server (500)", args: { outcome: "server error (500)" }, play: signIn };
export const Offline: Story = { name: "Error, offline", args: { outcome: "offline" }, play: signIn };
