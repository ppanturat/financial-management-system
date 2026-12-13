import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { ItemsEditor, newItem, type ItemDraft, type ItemErrors } from "@/components/doc/items-editor";
import { ItemsView } from "@/components/doc/items-view";
import { quotation } from "../../.storybook/mocks/data";

const meta: Meta = {
  title: "Shared/Items",
  decorators: [(Story) => <div className="max-w-4xl rounded-[22px] bg-card p-5"><Story /></div>],
};
export default meta;

type Story = StoryObj;

export const View: Story = { name: "View, with lines", render: () => <ItemsView items={quotation.items} /> };
export const ViewEmpty: Story = { name: "View, no lines", render: () => <ItemsView items={[]} /> };

/** A rough line total for the story; the real forms use lib/invoice-estimate.ts. */
function lineTotal(item: ItemDraft): string | null {
  const q = Number(item.quantity);
  const p = Number(item.unitPrice);
  return item.unitPrice === "" || Number.isNaN(q) || Number.isNaN(p) ? null : (q * p).toFixed(2);
}

function Editor({ initial, errors = {}, disabled }: { initial: ItemDraft[]; errors?: ItemErrors; disabled?: boolean }) {
  const [items, setItems] = useState(initial);
  return <ItemsEditor items={items} lineTotals={items.map(lineTotal)} errors={errors} disabled={disabled} onChange={setItems} />;
}

const filled = () => [
  newItem({ description: "Website design (5 pages)", quantity: "1", unitPrice: "45000.00" }),
  newItem({ description: "Hosting, 12 months", quantity: "12", unitPrice: "800.00" }),
];

export const Edit: Story = { name: "Editor", render: () => <Editor initial={filled()} /> };
export const EditNew: Story = { name: "Editor, one empty line", render: () => <Editor initial={[newItem()]} /> };

export const EditErrors: Story = {
  name: "Editor, errors",
  render: () => {
    const items = [newItem({ description: "", quantity: "0", unitPrice: "abc" }), ...filled()];
    return (
      <Editor
        initial={items}
        errors={{
          [items[0].key]: {
            description: "Add a description.",
            quantity: "Quantity must be more than 0.",
            unitPrice: "Unit price must be a number.",
          },
        }}
      />
    );
  },
};

export const EditDisabled: Story = { name: "Editor, disabled", render: () => <Editor initial={filled()} disabled /> };
