import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StatusBanner } from "@/components/doc/status-banner";

type Doc = Parameters<typeof StatusBanner>[0]["doc"];

const base: Doc = {
  status: "DRAFT",
  rejectReason: null,
  createdBy: { name: "Ben Sales" },
  approvedBy: null,
  approvedAt: null,
};

/** The line under a document's buttons that says where it stands. */
const meta: Meta<typeof StatusBanner> = {
  title: "Shared/Status banner",
  component: StatusBanner,
  args: { doc: base, isOwner: true },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
};
export default meta;

type Story = StoryObj<typeof StatusBanner>;

export const DraftOwner: Story = { name: "Draft, owner (nothing shown)" };
export const DraftNotOwner: Story = { name: "Draft, someone else's", args: { isOwner: false } };
export const Submitted: Story = { args: { doc: { ...base, status: "SUBMITTED" } } };
export const Approved: Story = {
  args: {
    doc: { ...base, status: "APPROVED", approvedBy: { name: "Anna Admin" }, approvedAt: "2026-12-11T08:40:00.000Z" },
  },
};
export const RejectedOwner: Story = {
  name: "Rejected, owner",
  args: { doc: { ...base, status: "REJECTED", rejectReason: "Hosting price is out of date" } },
};
export const RejectedAdmin: Story = {
  name: "Rejected, admin view",
  args: { doc: { ...base, status: "REJECTED", rejectReason: "Hosting price is out of date" }, isOwner: false },
};
