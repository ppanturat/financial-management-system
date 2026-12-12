"use client";

import Link from "next/link";
import { ErrorBanner } from "@/components/doc/error-banner";
import { baht, formatDate } from "@/components/doc/format";
import { Card } from "@/components/doc/ui";
import { StatusBadge } from "@/components/status-badge";
import type { Invoice } from "@/lib/invoice-api";
import { centsToString, toCents } from "@/lib/money";
import { listReceipts, methodLabel, type Receipt } from "@/lib/receipt-api";
import { useLoad } from "@/lib/use-load";
import { useRealtime } from "@/lib/use-realtime";

const th = "bg-[#F4F6F3] px-3.5 py-3 text-left text-[13px] font-medium text-[#5F6B66]";
const td = "border-b border-[#EEF0EE] px-3.5 py-3 text-sm align-top";
/** Left out on a phone, so the amount and status stay on screen. */
const wide = "hidden sm:table-cell";

/**
 * Money on an approved invoice. Paid = approved receipts. Pending = draft and submitted ones,
 * which also use up room (D9). Left = remainingAmount. The three add up to the total.
 */
export function InvoicePayments({ invoice }: { invoice: Invoice }) {
  const { data, error, reload } = useLoad(
    (signal) => listReceipts({ invoiceId: invoice.id, pageSize: 100 }, signal),
    invoice.id,
  );
  useRealtime(["RECEIPT"], reload);

  const total = toCents(invoice.total) ?? 0;
  const paid = toCents(invoice.paidAmount) ?? 0;
  const left = toCents(invoice.remainingAmount) ?? 0;
  const pending = Math.max(0, total - paid - left);
  const share = (cents: number) => (total > 0 ? Math.min(100, (cents / total) * 100) : 0);

  return (
    <Card>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-44 flex-1">
          <p className="text-sm text-muted">Paid</p>
          <p className="text-[28px] font-semibold text-forest-900">
            {baht(invoice.paidAmount)}{" "}
            <span className="text-[15px] font-medium text-muted">of {baht(invoice.total)}</span>
          </p>
        </div>
        {pending > 0 ? (
          <div className="text-right">
            <p className="text-sm text-muted">On draft or submitted receipts</p>
            <p className="text-xl font-semibold text-[#9A5B00]">{baht(centsToString(pending))}</p>
          </div>
        ) : null}
        <div className="text-right">
          <p className="text-sm text-muted">Left to record</p>
          <p className="text-xl font-semibold text-lavender-text">{baht(invoice.remainingAmount)}</p>
        </div>
      </div>
      <div
        className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-[#EEF0EE]"
        role="progressbar"
        aria-label="Paid"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share(paid))}
      >
        <div className="bg-linear-to-r from-lavender-500 to-lavender-600" style={{ width: `${share(paid)}%` }} />
        <div className="bg-[#F2A81B]" style={{ width: `${share(pending)}%` }} />
      </div>

      <h3 className="mt-5 mb-2 text-[15px] font-semibold">Receipts</h3>
      <ErrorBanner error={error} onRetry={reload} />
      {data ? (
        data.data.length === 0 ? (
          <p className="text-sm text-muted">No receipts yet.</p>
        ) : (
          <ReceiptRows rows={data.data} />
        )
      ) : error ? null : (
        <p className="text-sm text-muted">Loading...</p>
      )}
    </Card>
  );
}

function ReceiptRows({ rows }: { rows: Receipt[] }) {
  return (
    <div className="overflow-x-auto rounded-[14px]">
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th scope="col" className={th}>Receipt</th>
            <th scope="col" className={`${th} ${wide}`}>Payment date</th>
            <th scope="col" className={`${th} ${wide}`}>Method</th>
            <th scope="col" className={`${th} text-right`}>Amount</th>
            <th scope="col" className={th}>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const rejected = r.status === "REJECTED";
            return (
              <tr key={r.id}>
                <td className={td}>
                  <Link href={`/receipts/${r.id}`} className="font-semibold hover:underline">
                    {r.number}
                  </Link>
                  {rejected ? <p className="mt-0.5 text-xs text-danger">Not counted: rejected</p> : null}
                </td>
                <td className={`${td} ${wide}`}>{formatDate(r.paymentDate)}</td>
                <td className={`${td} ${wide}`}>{methodLabel(r.paymentMethod)}</td>
                <td className={`${td} text-right font-semibold ${rejected ? "text-muted line-through" : ""}`}>
                  {baht(r.amount)}
                </td>
                <td className={td}><StatusBadge status={r.status} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
