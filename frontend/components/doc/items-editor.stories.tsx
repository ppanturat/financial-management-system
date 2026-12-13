import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { ItemsEditor, newItem, type ItemDraft, type ItemErrors } from "@/components/doc/items-editor";
import { editableLines, type LineInput } from "../../.storybook/mocks/data";

type Args = {
  items: LineInput[];
  disabled: boolean;
  /** Puts these messages on the first line. */
  descriptionError: string;
  quantityError: string;
  unitPriceError: string;
  onChange: (items: ItemDraft[]) => void;
};

/** A rough line total for the story; the real forms use lib/invoice-estimate.ts. */
function lineTotal(item: ItemDraft): string | null {
  const q = Number(item.quantity);
  const p = Number(item.unitPrice);
  return item.unitPrice === "" || Number.isNaN(q) || Number.isNaN(p) ? null : (q * p).toFixed(2);
}

function Editor({ items: initial, disabled, descriptionError, quantityError, unitPriceError, onChange }: Args) {
  const [items, setItems] = useState(() => (initial.length ? initial : [{ description: "", quantity: "1", unitPrice: "" }]).map((l) => newItem(l)));
  const first = items[0]?.key;
  const errors: ItemErrors =
    first && (descriptionError || quantityError || unitPriceError)
      ? {
          [first]: {
            description: descriptionError || undefined,
            quantity: quantityError || undefined,
            unitPrice: unitPriceError || undefined,
          },
        }
      : {};
  return (
    <ItemsEditor
      items={items}
      lineTotals={items.map(lineTotal)}
      errors={errors}
      disabled={disabled}
      onChange={(next) => {
        setItems(next);
        onChange(next);
      }}
    />
  );
}

const meta: Meta<Args> = {
  title: "Shared/Items editor",
  render: (args) => (
    <div className="max-w-4xl rounded-[22px] bg-card p-5">
      <Editor {...args} />
    </div>
  ),
  args: { items: editableLines, disabled: false, descriptionError: "", quantityError: "", unitPriceError: "", onChange: fn() },
  argTypes: { items: { control: "object" } },
};
export default meta;

type Story = StoryObj<Args>;

export const Default: Story = {};
export const OneEmptyLine: Story = { args: { items: [] } };
export const Errors: Story = {
  args: {
    items: [{ description: "", quantity: "0", unitPrice: "abc" }, ...editableLines],
    descriptionError: "Add a description.",
    quantityError: "Quantity must be more than 0.",
    unitPriceError: "Unit price must be a number.",
  },
};
export const Disabled: Story = { args: { disabled: true } };
