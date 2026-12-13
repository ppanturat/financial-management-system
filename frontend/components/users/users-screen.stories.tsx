import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import UsersPage from "@/app/(app)/admin/users/page";
import type { User } from "@/lib/api";
import { list, ok, outcomeArg, outcomeReply, replyFor, roleArg, stateArg, type LoadState, type Outcome, type Role } from "../../.storybook/mocks/api";
import { objectArg } from "../../.storybook/mocks/args";
import { users } from "../../.storybook/mocks/data";

type Args = { role: Role; state: LoadState; users: User[]; createOutcome: Outcome; updateOutcome: Outcome };

/**
 * app/(app)/admin/users/page.tsx. New user sends POST /users, Edit (name, role, active, password)
 * PATCH /users/:id, both to the mock API (see Actions).
 */
const meta: Meta<Args> = {
  title: "Screens/Users",
  render: () => <UsersPage />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/admin/users" } },
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      return [
        list("/users", a.state === "data" ? a.users : replyFor(a.state, null)),
        {
          method: "POST",
          path: "/users",
          reply: outcomeReply(a.createOutcome, ({ body }) => ok({ id: "u-new", isActive: true, lineLinked: false, ...(body as object) })),
        },
        {
          method: "PATCH",
          path: /^\/users\/[^/]+$/,
          reply: outcomeReply(a.updateOutcome, ({ url, body }) =>
            ok({ ...(a.users.find((u) => url.pathname.endsWith(u.id)) ?? a.users[0]), ...(body as object) }),
          ),
        },
      ];
    },
  },
  args: { role: "ADMIN", state: "data", users, createOutcome: "succeeds", updateOutcome: "succeeds" },
  argTypes: {
    role: roleArg,
    state: stateArg(["data", "loading", "error", "offline"]),
    users: objectArg("All users: name, email, role, isActive, lineLinked."),
    createOutcome: outcomeArg,
    updateOutcome: outcomeArg,
  },
};
export default meta;

type Story = StoryObj<Args>;

export const WithData: Story = {};
export const Empty: Story = { name: "Empty (search finds nobody)", args: { users: [] } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "offline" } };
export const NotAdmin: Story = { name: "User (admin only)", args: { role: "USER" } };

export const NewUser: Story = {
  name: "New user dialog",
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /New user/ }));
  },
};

export const NewUserFails: Story = {
  name: "New user dialog, email taken (409)",
  args: { createOutcome: "fails (409)" },
  play: NewUser.play,
};

export const EditUser: Story = {
  name: "Edit user dialog",
  play: async ({ canvas, userEvent }) => {
    const edit = await canvas.findAllByRole("button", { name: /Edit/ });
    await userEvent.click(edit[1]);
  },
};
