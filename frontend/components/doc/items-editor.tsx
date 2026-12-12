"use client";

import { Plus, Trash2 } from "lucide-react";
import { baht } from "@/components/doc/format";
import { Button, inputClass } from "@/components/doc/ui";

export type ItemDraft = { key: string; description: string; quantity: string; unitPrice: string };

/** Errors per row, keyed by ItemDraft.key. */
export type ItemErrors = Record<
  string,
  { description?: string; quantity?: string; unitPrice?: string }
>;

export const MAX_ITEMS = 100;

let counter = 0;

/** A new row. The key only identifies the row in React; it is never sent. */
export function newItem(values: Partial<Omit<ItemDraft, "key">> = {}): ItemDraft {
  counter += 1;
  return { key: `item-${counter}`, description: "", quantity: "1", unitPrice: "", ...values };
}

// Narrower than 40rem each line is a small card; from 40rem it is a table row.
const cell =
  "block @min-[40rem]:table-cell @min-[40rem]:border-b @min-[40rem]:border-[#EEF0EE] @min-[40rem]:px-2 @min-[40rem]:py-2.5 @min-[40rem]:align-top";
/** Column name above a field, only in the card layout (the table has a header row). */
const cardLabel = "mb-1 block text-xs text-muted @min-[40rem]:hidden";
const head = "bg-[#F4F6F3] px-2 py-3 text-left text-[13px] font-medium text-[#5F6B66]";

/** The lines table of a document form. Quantity and price are strings, as in docs/api.md. */
export function ItemsEditor({
  items,
  lineTotals,
  errors,
  disabled,
  onChange,
}: {
  items: ItemDraft[];
  /** Estimated line totals, same order as items (null = not valid yet). */
  lineTotals: (string | null)[];
  errors: ItemErrors;
  disabled?: boolean;
  onChange: (items: ItemDraft[]) => void;
}) {
  function edit(key: string, field: "description" | "quantity" | "unitPrice", value: string) {
    onChange(items.map((it) => (it.key === key ? { ...it, [field]: value } : it)));
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="@container">
        <table className="block w-full @min-[40rem]:table @min-[40rem]:border-separate @min-[40rem]:border-spacing-0">
          <thead className="hidden @min-[40rem]:table-header-group">
            <tr>
              <th scope="col" className={`${head} w-1/2 rounded-tl-[14px]`}>Description</th>
              <th scope="col" className={`${head} w-[12%] text-right`}>Qty</th>
              <th scope="col" className={`${head} w-[17%] text-right`}>Unit price</th>
              <th scope="col" className={`${head} w-[16%] text-right`}>Line total</th>
              <th scope="col" className={`${head} w-14 rounded-tr-[14px]`}>
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody className="flex flex-col gap-3 @min-[40rem]:table-row-group">
            {items.map((item, i) => {
              const err = errors[item.key] ?? {};
              const n = i + 1;
              return (
                <tr
                  key={item.key}
                  className="grid grid-cols-2 gap-3 rounded-[14px] border border-[#E7EAE7] p-3 @min-[40rem]:table-row"
                >
                  <td className={`${cell} col-span-2`}>
                    <span aria-hidden className={cardLabel}>Description</span>
                    <input
                      aria-label={`Line ${n} description`}
                      value={item.description}
                      disabled={disabled}
                      aria-invalid={!!err.description}
                      onChange={(e) => edit(item.key, "description", e.target.value)}
                      className={`${inputClass(!!err.description)} h-11`}
                    />
                    {err.description ? <p className="mt-1 text-xs text-danger">{err.description}</p> : null}
                  </td>
                  <td className={cell}>
                    <span aria-hidden className={cardLabel}>Qty</span>
                    <input
                      aria-label={`Line ${n} quantity`}
                      inputMode="decimal"
                      value={item.quantity}
                      disabled={disabled}
                      aria-invalid={!!err.quantity}
                      onChange={(e) => edit(item.key, "quantity", e.target.value)}
                      className={`${inputClass(!!err.quantity)} h-11 text-right`}
                    />
                    {err.quantity ? <p className="mt-1 text-xs text-danger">{err.quantity}</p> : null}
                  </td>
                  <td className={cell}>
                    <span aria-hidden className={cardLabel}>Unit price</span>
                    <input
                      aria-label={`Line ${n} unit price`}
                      inputMode="decimal"
                      value={item.unitPrice}
                      disabled={disabled}
                      aria-invalid={!!err.unitPrice}
                      onChange={(e) => edit(item.key, "unitPrice", e.target.value)}
                      className={`${inputClass(!!err.unitPrice)} h-11 text-right`}
                    />
                    {err.unitPrice ? <p className="mt-1 text-xs text-danger">{err.unitPrice}</p> : null}
                  </td>
                  <td className={`${cell} self-center text-sm font-semibold @min-[40rem]:pt-[22px] @min-[40rem]:text-right`}>
                    <span aria-hidden className={cardLabel}>Line total</span>
                    {lineTotals[i] ? baht(lineTotals[i]) : "-"}
                  </td>
                  <td className={`${cell} justify-self-end self-end`}>
                    <button
                      type="button"
                      aria-label={`Remove line ${n}`}
                      disabled={disabled || items.length === 1}
                      onClick={() => onChange(items.filter((it) => it.key !== item.key))}
                      className="flex size-11 items-center justify-center rounded-xl border border-line bg-card text-[#C2261D] outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-lavender-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Button
        variant="accent"
        className="h-11 self-start"
        disabled={disabled || items.length >= MAX_ITEMS}
        onClick={() => onChange([...items, newItem()])}
      >
        <Plus size={16} aria-hidden />
        Add line
      </Button>
    </div>
  );
}
