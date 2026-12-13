import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, within } from "storybook/test";
import { DeleteDialog } from "@/components/doc/delete-dialog";
import { ApiError } from "@/lib/api";

type Args = {
  title: string;
  body: string;
  /** What onConfirm does after it is called. */
  outcome: "succeeds" | "fails (409)" | "never answers";
  onConfirm: () => void;
  onClose: () => void;
};

function confirmFor(outcome: Args["outcome"], log: () => void) {
  return async () => {
    log();
    if (outcome === "never answers") return new Promise<void>(() => {});
    if (outcome === "fails (409)") {
      throw new ApiError(409, { statusCode: 409, message: "This quotation is no longer a draft" });
    }
  };
}

const meta: Meta<Args> = {
  title: "Shared/Delete dialog",
  parameters: { layout: "fullscreen" },
  render: ({ title, body, outcome, onConfirm, onClose }) => (
    <DeleteDialog title={title} onConfirm={confirmFor(outcome, onConfirm)} onClose={onClose}>
      {body}
    </DeleteDialog>
  ),
  args: {
    title: "Delete Q-20261212-0001?",
    body: "This draft and its lines are deleted for good. Its number is not used again.",
    outcome: "succeeds",
    onConfirm: fn(),
    onClose: fn(),
  },
  argTypes: { outcome: { control: "inline-radio", options: ["succeeds", "fails (409)", "never answers"] } },
};
export default meta;

type Story = StoryObj<Args>;

export const Default: Story = {};

export const Deleting: Story = {
  args: { outcome: "never answers" },
  play: async ({ userEvent }) => {
    const page = within(document.body);
    await userEvent.click(await page.findByRole("button", { name: "Delete" }));
    await expect(await page.findByRole("button", { name: "Deleting..." })).toBeDisabled();
  },
};

export const Fails: Story = {
  args: { outcome: "fails (409)" },
  play: async ({ userEvent }) => {
    const page = within(document.body);
    await userEvent.click(await page.findByRole("button", { name: "Delete" }));
    await page.findByRole("alert");
  },
};
