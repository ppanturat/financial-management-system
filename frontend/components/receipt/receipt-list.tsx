"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Receipt as ReceiptIcon, Search } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { ErrorBanner } from "@/components/doc/error-banner";
import { baht, formatDate } from "@/components/doc/format";
import { Card, LinkButton, buttonClass, inputClass, tapArea } from "@/components/doc/ui";
import { PageTitle } from "@/components/page-title";
import { StatusBadge } from "@/components/status-badge";
import { invoiceActions } from "@/lib/invoice-actions";
import { listReceipts, methodLabel, type Receipt, type ReceiptListQuery } from "@/lib/receipt-api";
import { useLoad } from "@/lib/use-load";
import { useRealtime } from "@/lib/use-realtime";

const PAGE_SIZE = 20;

const FILTERS: { value: NonNullable<ReceiptListQuery["status"]>; label: string }[] = [
  { value: "", label: "All" },
  { value: "DRAFT", label: "Draft" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

export function ReceiptList() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [status, setStatus] = useState<NonNullable<ReceiptListQuery["status"]>>("");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // Wait for a pause in typing before asking the server.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const { data, error, loading, reload } = useLoad(
    (signal) => listReceipts({ page, pageSize: PAGE_SIZE, status, search }, signal),
    `${page}|${status}|${search}`,
  );
  useRealtime(["RECEIPT"], reload);

  const rows = data?.data ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = status !== "" || search !== "";

  function clearFilters() {
    setStatus("");
    setInput("");
    setSearch("");
    setPage(1);
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <PageTitle>Receipts</PageTitle>
        <p className="mt-0.5 text-sm text-muted">
          {isAdmin ? "Every payment received." : "Your payments received."} A receipt starts from an approved
          invoice.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const on = status === f.value;
            return (
              <button
                key={f.value || "all"}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setStatus(f.value);
                  setPage(1);
                }}
                className={`min-h-11 rounded-full border px-4 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-lavender-500 ${
                  on
                    ? "border-transparent bg-linear-to-br from-lime-300 to-lime-500 font-semibold text-forest-900"
                    : "border-line bg-card text-[#5F6B66]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        <div className="relative min-w-60 flex-1 sm:max-w-sm sm:flex-none sm:basis-80">
          <label htmlFor="receipt-search" className="sr-only">
            Search receipts
          </label>
          <Search
            size={18}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
          />
          <input
            id="receipt-search"
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search number or customer"
            className={`${inputClass()} h-11 pl-10`}
          />
        </div>
      </div>

      <ErrorBanner error={error} onRetry={reload} />

      {rows.length === 0 && !loading && !error ? (
        <Card className="flex min-h-72 flex-col items-center justify-center gap-3 text-center">
          <span className="flex size-16 items-center justify-center rounded-[20px] bg-lavender-50 text-lavender-text">
            <ReceiptIcon size={30} aria-hidden />
          </span>
          {filtered ? (
            <>
              <p className="text-lg font-semibold">No receipts match</p>
              <p className="max-w-sm text-sm text-muted">Try another status or a different search.</p>
              <button type="button" onClick={clearFilters} className={buttonClass("secondary")}>
                Clear filters
              </button>
            </>
          ) : (
            <>
              <p className="text-lg font-semibold">No receipts yet</p>
              <p className="max-w-sm text-sm text-muted">
                Open an approved invoice and choose Record payment.
              </p>
              <LinkButton href="/invoices" variant="primary">
                Go to invoices
              </LinkButton>
            </>
          )}
        </Card>
      ) : (
        <div className={loading ? "opacity-60 transition-opacity" : ""} aria-busy={loading}>
          <DesktopTable rows={rows} isAdmin={isAdmin} />
          <MobileCards rows={rows} isAdmin={isAdmin} />
        </div>
      )}

      {total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <span>
            {(page - 1) * PAGE_SIZE + 1}-{Math.min(page * PAGE_SIZE, total)} of {total}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className={buttonClass("secondary")}
            >
              Previous
            </button>
            <span aria-live="polite">
              Page {page} of {pages}
            </span>
            <button
              type="button"
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
              className={buttonClass("secondary")}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RowActions({ receipt }: { receipt: Receipt }) {
  const { user } = useAuth();
  const { canEdit } = invoiceActions(receipt, user);
  return (
    <div className="flex gap-2">
      <Link href={`/receipts/${receipt.id}`} className={buttonClass("secondary", "h-10 px-3.5")}>
        View
      </Link>
      {canEdit ? (
        <Link href={`/receipts/${receipt.id}/edit`} className={buttonClass("accent", "h-10 px-3.5")}>
          Edit
        </Link>
      ) : null}
    </div>
  );
}

const th =
  "bg-[#F4F6F3] px-1.5 py-3 text-left text-[13px] font-medium text-[#5F6B66] first:rounded-tl-[14px] last:rounded-tr-[14px]";
const td = "border-b border-[#EEF0EE] px-1.5 py-3.5 align-middle text-sm";

function DesktopTable({ rows, isAdmin }: { rows: Receipt[]; isAdmin: boolean }) {
  if (rows.length === 0) return null;
  return (
    <div className="hidden overflow-x-auto rounded-[22px] border border-[#E7EAE7] bg-card xl:block">
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th scope="col" className={th}>Receipt</th>
            <th scope="col" className={th}>Invoice</th>
            <th scope="col" className={th}>Customer</th>
            {isAdmin ? <th scope="col" className={th}>Owner</th> : null}
            <th scope="col" className={th}>Paid on</th>
            <th scope="col" className={`${th} hidden 2xl:table-cell`}>Method</th>
            <th scope="col" className={`${th} text-right`}>Amount</th>
            <th scope="col" className={th}>Status</th>
            <th scope="col" className={th}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className={`${td} whitespace-nowrap`}>
                <Link href={`/receipts/${r.id}`} className="font-semibold text-text hover:underline">
                  {r.number}
                </Link>
              </td>
              <td className={`${td} whitespace-nowrap`}>
                <Link href={`/invoices/${r.invoiceId}`} className="text-lavender-text hover:underline">
                  {r.invoiceNumber}
                </Link>
              </td>
              <td className={td}>
                {r.customerName}
                {r.status === "REJECTED" && r.rejectReason ? (
                  <p className="mt-0.5 text-xs text-danger">Reason: {r.rejectReason}</p>
                ) : null}
              </td>
              {isAdmin ? <td className={td}>{r.createdBy.name}</td> : null}
              <td className={td}>{formatDate(r.paymentDate)}</td>
              <td className={`${td} hidden 2xl:table-cell`}>{methodLabel(r.paymentMethod)}</td>
              <td className={`${td} text-right font-semibold`}>{baht(r.amount)}</td>
              <td className={td}><StatusBadge status={r.status} /></td>
              <td className={td}><RowActions receipt={r} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MobileCards({ rows, isAdmin }: { rows: Receipt[]; isAdmin: boolean }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2 xl:hidden">
      {rows.map((r) => (
        <li
          key={r.id}
          className="flex flex-col gap-2 rounded-[18px] border border-[#E7EAE7] bg-card px-4 py-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <Link href={`/receipts/${r.id}`} className={`font-semibold ${tapArea}`}>
              {r.number}
            </Link>
            <StatusBadge status={r.status} />
          </div>
          <p className="text-sm">{r.customerName}</p>
          <p className="text-xs text-muted">For {r.invoiceNumber}</p>
          {isAdmin ? <p className="text-xs text-muted">Owner: {r.createdBy.name}</p> : null}
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted">Paid {formatDate(r.paymentDate)}</span>
            <span className="font-semibold">{baht(r.amount)}</span>
          </div>
          <RowActions receipt={r} />
        </li>
      ))}
    </ul>
  );
}
