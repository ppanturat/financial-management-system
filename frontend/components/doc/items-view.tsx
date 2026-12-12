import { baht, formatQty } from "@/components/doc/format";

type Line = { lineNo: number; description: string; quantity: string; unitPrice: string; lineTotal: string };

const th = "bg-[#F4F6F3] px-3.5 py-3 text-left text-[13px] font-medium text-[#5F6B66]";
const td = "border-b border-[#EEF0EE] px-3.5 py-3.5 text-sm align-top";

/** The lines of a saved document: a list when narrow, a table from 34rem. */
export function ItemsView({ items }: { items: Line[] }) {
  return (
    <div className="@container">
      <ul className="@min-[34rem]:hidden">
        {items.map((item) => (
          <li key={item.lineNo} className="border-b border-[#EEF0EE] py-3 text-sm">
            <p className="break-words whitespace-pre-line">
              {item.lineNo}. {item.description}
            </p>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-muted">
                {formatQty(item.quantity)} × {baht(item.unitPrice)}
              </span>
              <span className="ml-auto font-semibold">{baht(item.lineTotal)}</span>
            </div>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto rounded-[14px] @min-[34rem]:block">
        <table className="w-full border-separate border-spacing-0">
          <thead>
            <tr>
              <th scope="col" className={`${th} w-[6%] rounded-tl-[14px]`}>#</th>
              <th scope="col" className={`${th} w-[52%]`}>Description</th>
              <th scope="col" className={`${th} w-[10%] text-right`}>Qty</th>
              <th scope="col" className={`${th} w-[16%] text-right`}>Unit price</th>
              <th scope="col" className={`${th} w-[16%] rounded-tr-[14px] text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.lineNo}>
                <td className={td}>{item.lineNo}</td>
                <td className={`${td} whitespace-pre-line`}>{item.description}</td>
                <td className={`${td} text-right`}>{formatQty(item.quantity)}</td>
                <td className={`${td} text-right`}>{baht(item.unitPrice)}</td>
                <td className={`${td} text-right font-semibold`}>{baht(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
