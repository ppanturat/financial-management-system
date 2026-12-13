import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StatusBadge } from "@/components/status-badge";

const meta: Meta<typeof StatusBadge> = {
  title: "Shared/Status badge",
  component: StatusBadge,
  args: { status: "DRAFT" },
  argTypes: { status: { control: "inline-radio", options: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"] } },
};
export default meta;

type Story = StoryObj<typeof StatusBadge>;

export const Draft: Story = {};
export const Submitted: Story = { args: { status: "SUBMITTED" } };
export const Approved: Story = { args: { status: "APPROVED" } };
export const Rejected: Story = { args: { status: "REJECTED" } };

export const All: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <StatusBadge status="DRAFT" />
      <StatusBadge status="SUBMITTED" />
      <StatusBadge status="APPROVED" />
      <StatusBadge status="REJECTED" />
    </div>
  ),
};
