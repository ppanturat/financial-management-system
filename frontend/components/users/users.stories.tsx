import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import UsersPage from "@/app/(app)/admin/users/page";
import { LOADING, OFFLINE, fail, list } from "../../.storybook/mocks/api";
import { normalUser, users } from "../../.storybook/mocks/data";

const routes = [
  list("/users", users),
  { method: "POST" as const, path: "/users", reply: fail(409, "A user with this email already exists") },
  { method: "PATCH" as const, path: /^\/users\/[^/]+$/, reply: ({ body }: { body: unknown }) => ({ status: 200, body: { ...users[1], ...(body as object) } }) },
];

const meta: Meta = {
  title: "Screens/Users",
  render: () => <UsersPage />,
  parameters: { layout: "fullscreen", app: "shell", nextjs: { navigation: { pathname: "/admin/users" } }, api: routes },
};
export default meta;

type Story = StoryObj;

export const WithData: Story = {};
export const Empty: Story = { name: "Empty (search finds nobody)", parameters: { api: [list("/users", [])] } };
export const Loading: Story = { parameters: { api: [list("/users", LOADING)] } };
export const Error: Story = { parameters: { api: [list("/users", OFFLINE)] } };
export const NotAdmin: Story = { name: "User (admin only)", parameters: { user: normalUser } };

export const NewUser: Story = {
  name: "New user dialog",
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /New user/ }));
  },
};

export const EditUser: Story = {
  name: "Edit user dialog",
  play: async ({ canvas, userEvent }) => {
    const edit = await canvas.findAllByRole("button", { name: /Edit/ });
    await userEvent.click(edit[1]);
  },
};
