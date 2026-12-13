import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Card } from "@/components/doc/ui";

type Args = { title: string; body: string; muted: string };

const meta: Meta<Args> = {
  title: "Shared/Card",
  render: ({ title, body, muted }) => (
    <div className="max-w-md">
      <Card title={title || undefined}>
        <p className="text-sm">{body}</p>
        {muted ? <p className="text-sm text-muted">{muted}</p> : null}
      </Card>
    </div>
  ),
  args: { title: "Customer", body: "Green Leaf Co., Ltd.", muted: "88 Sukhumvit Road, Bangkok 10110" },
};
export default meta;

type Story = StoryObj<Args>;

export const WithTitle: Story = {};
export const NoTitle: Story = { args: { title: "", body: "A card with no title.", muted: "" } };
