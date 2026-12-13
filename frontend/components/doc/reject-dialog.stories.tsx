import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn, within } from "storybook/test";
import { RejectDialog } from "@/components/doc/reject-dialog";
import { ApiError } from "@/lib/api";

type Args = {
  number: string;
  ownerName: string;
  outcome: "succeeds" | "fails (409)" | "never answers";
  onReject: (reason: string) => void;
  onClose: () => void;
};

const meta: Meta<Args> = {
  title: "Shared/Reject dialog",
  parameters: { layout: "fullscreen" },
  render: ({ number, ownerName, outcome, onReject, onClose }) => (
    <RejectDialog
      number={number}
      ownerName={ownerName}
      onClose={onClose}
      onReject={async (reason) => {
        onReject(reason);
        if (outcome === "never answers") return new Promise<void>(() => {});
        if (outcome === "fails (409)") {
          throw new ApiError(409, { statusCode: 409, message: "Only a SUBMITTED quotation can be rejected" });
        }
      }}
    />
  ),
  args: { number: "Q-20261211-0001", ownerName: "Ben Sales", outcome: "succeeds", onReject: fn(), onClose: fn() },
  argTypes: { outcome: { control: "inline-radio", options: ["succeeds", "fails (409)", "never answers"] } },
};
export default meta;

type Story = StoryObj<Args>;

export const Default: Story = {};

export const ReasonMissing: Story = {
  play: async ({ userEvent }) => {
    const page = within(document.body);
    await userEvent.click(await page.findByRole("button", { name: "Reject" }));
    await page.findByText("Add a reason so the owner knows what to fix.");
  },
};

export const Fails: Story = {
  args: { outcome: "fails (409)" },
  play: async ({ userEvent }) => {
    const page = within(document.body);
    await userEvent.type(await page.findByRole("textbox"), "Hosting price is out of date");
    await userEvent.click(page.getByRole("button", { name: "Reject" }));
    await page.findByRole("alert");
  },
};
