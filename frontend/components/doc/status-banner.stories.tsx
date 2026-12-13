import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StatusBanner } from "@/components/doc/status-banner";
import type { DocumentStatus } from "@/components/status-badge";

type Args = {
  status: DocumentStatus;
  isOwner: boolean;
  ownerName: string;
  approverName: string;
  approvedAt: string;
  rejectReason: string;
};

/** The line under a document's buttons that says where it stands. */
const meta: Meta<Args> = {
  title: "Shared/Status banner",
  render: ({ status, isOwner, ownerName, approverName, approvedAt, rejectReason }) => (
    <div className="max-w-2xl">
      <StatusBanner
        isOwner={isOwner}
        doc={{
          status,
          rejectReason: rejectReason || null,
          createdBy: { name: ownerName },
          approvedBy: approverName ? { name: approverName } : null,
          approvedAt: approvedAt || null,
        }}
      />
    </div>
  ),
  args: {
    status: "DRAFT",
    isOwner: true,
    ownerName: "Ben Sales",
    approverName: "Anna Admin",
    approvedAt: "2026-12-11T08:40:00.000Z",
    rejectReason: "Hosting price is out of date",
  },
  argTypes: { status: { control: "inline-radio", options: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"] } },
};
export default meta;

type Story = StoryObj<Args>;

export const DraftOwner: Story = { name: "Draft, owner (nothing shown)" };
export const DraftNotOwner: Story = { name: "Draft, someone else's", args: { isOwner: false } };
export const Submitted: Story = { args: { status: "SUBMITTED" } };
export const Approved: Story = { args: { status: "APPROVED" } };
export const RejectedOwner: Story = { name: "Rejected, owner", args: { status: "REJECTED" } };
export const RejectedAdmin: Story = { name: "Rejected, admin view", args: { status: "REJECTED", isOwner: false } };
