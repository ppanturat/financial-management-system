import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ItemsView } from "@/components/doc/items-view";
import { editableLines, toLines, type LineInput } from "../../.storybook/mocks/data";

type Args = { items: LineInput[] };

/** The lines of a saved document. Edit `items` to change them; line totals are worked out from them. */
const meta: Meta<Args> = {
  title: "Shared/Items view",
  render: ({ items }) => (
    <div className="max-w-4xl rounded-[22px] bg-card p-5">
      <ItemsView items={toLines(items)} />
    </div>
  ),
  args: { items: editableLines },
  argTypes: { items: { control: "object" } },
};
export default meta;

type Story = StoryObj<Args>;

export const WithLines: Story = {};
export const NoLines: Story = { args: { items: [] } };
