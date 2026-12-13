import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { DeleteDialog } from "@/components/doc/delete-dialog";
import { Dialog } from "@/components/doc/dialog";
import { RejectDialog } from "@/components/doc/reject-dialog";
import { Button } from "@/components/doc/ui";
import { ApiError } from "@/lib/api";

const never = () => new Promise<void>(() => {});
const failing = () => Promise.reject(new ApiError(409, { statusCode: 409, message: "This quotation is no longer a draft" }));

// The dialogs use the native <dialog>, which the browser shows in the top layer.
const meta: Meta = {
  title: "Shared/Dialogs",
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj;

export const Basic: Story = {
  render: () => (
    <Dialog title="Edit user" onClose={fn()}>
      <p className="text-sm">Any content goes here.</p>
      <div className="flex justify-end">
        <Button variant="primary">Save</Button>
      </div>
    </Dialog>
  ),
};

export const Delete: Story = {
  render: () => (
    <DeleteDialog title="Delete Q-20261212-0001?" onConfirm={fn(async () => {})} onClose={fn()}>
      This draft and its lines are deleted for good. Its number is not used again.
    </DeleteDialog>
  ),
};

export const DeleteBusy: Story = {
  name: "Delete, deleting",
  render: () => (
    <DeleteDialog title="Delete Q-20261212-0001?" onConfirm={never} onClose={fn()}>
      This draft and its lines are deleted for good.
    </DeleteDialog>
  ),
  play: async () => {
    const dialog = within(document.body);
    await userEvent.click(await dialog.findByRole("button", { name: "Delete" }));
    await expect(await dialog.findByRole("button", { name: "Deleting..." })).toBeDisabled();
  },
};

export const DeleteError: Story = {
  name: "Delete, error",
  render: () => (
    <DeleteDialog title="Delete Q-20261212-0001?" onConfirm={failing} onClose={fn()}>
      This draft and its lines are deleted for good.
    </DeleteDialog>
  ),
  play: async () => {
    const dialog = within(document.body);
    await userEvent.click(await dialog.findByRole("button", { name: "Delete" }));
    await dialog.findByRole("alert");
  },
};

export const Reject: Story = {
  render: () => <RejectDialog number="Q-20261211-0001" ownerName="Ben Sales" onReject={fn(async () => {})} onClose={fn()} />,
};

export const RejectMissingReason: Story = {
  name: "Reject, reason missing",
  render: () => <RejectDialog number="Q-20261211-0001" ownerName="Ben Sales" onReject={fn(async () => {})} onClose={fn()} />,
  play: async () => {
    const dialog = within(document.body);
    await userEvent.click(await dialog.findByRole("button", { name: "Reject" }));
    await dialog.findByText("Add a reason so the owner knows what to fix.");
  },
};
