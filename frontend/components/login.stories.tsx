import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import LoginPage from "@/app/login/page";
import { OFFLINE, fail } from "../.storybook/mocks/api";
import { adminUser } from "../.storybook/mocks/data";

/** app/login/page.tsx, logged out. */
const meta: Meta = {
  title: "Screens/Login",
  render: () => <LoginPage />,
  parameters: { layout: "fullscreen", user: null, nextjs: { navigation: { pathname: "/login" } } },
};
export default meta;

type Story = StoryObj;

const signIn = (reply: Parameters<typeof fail>[0] | typeof OFFLINE): Story => ({
  parameters: {
    api: [{ method: "POST", path: "/auth/login", reply: reply === OFFLINE ? OFFLINE : reply === 200 ? { status: 200, body: { accessToken: "storybook", user: adminUser } } : fail(reply, "Login failed") }],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByLabelText("Email"), "anna@example.com");
    await userEvent.type(canvas.getByLabelText("Password"), "wrong-password");
    await userEvent.click(canvas.getByRole("button", { name: "Sign in" }));
  },
});

export const Empty: Story = { name: "Empty (button disabled)" };
export const Filled: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByLabelText("Email"), "anna@example.com");
    await userEvent.type(canvas.getByLabelText("Password"), "secret-password");
  },
};
export const SigningIn: Story = {
  name: "Signing in",
  parameters: { api: [{ method: "POST", path: "/auth/login", reply: "loading" }] },
  play: signIn(401).play,
};
export const WrongPassword: Story = { name: "Error, wrong password (401)", ...signIn(401) };
export const Disabled: Story = { name: "Error, account disabled (403)", ...signIn(403) };
export const ServerError: Story = { name: "Error, server (500)", ...signIn(500) };
export const Offline: Story = { name: "Error, offline", ...signIn(OFFLINE) };
