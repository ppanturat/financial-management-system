"use client";

import { useEffect, useState } from "react";
import { FileText, Search } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { ErrorBanner } from "@/components/doc/error-banner";
import { baht, formatDate } from "@/components/doc/format";
import { Card, LinkButton, buttonClass, inputClass } from "@/components/doc/ui";
import { PageTitle } from "@/components/page-title";
import { listApprovedQuotations } from "@/lib/from-quotation-api";
import { useLoad } from "@/lib/use-load";

const PAGE_SIZE = 10;

/** Step 1 of "invoice from quotation": choose one of the approved quotations. */
export function QuotationPicker() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const { data, error, loading, reload } = useLoad(
    (signal) => listApprovedQuotations({ page, pageSize: PAGE_SIZE, search }, signal),
    `${page}|${search}`,
  );
  const rows = data?.data ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-5">
      <div>
        <PageTitle>Invoice from quotation</PageTitle>
        <p className="mt-0.5 text-sm text-muted">
          Choose an approved quotation. Its customer and items are copied, and you can change them
          before you submit.
        </p>
      </div>

      <div className="relative max-w-sm">
        <label htmlFor="quotation-search" className="sr-only">
          Search approved quotations
        </label>
        <Search
          size={18}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
        />
        <input
          id="quotation-search"
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search number or customer"
          className={`${inputClass()} h-11 pl-10`}
        />
      </div>

      <ErrorBanner error={error} onRetry={reload} />

      {rows.length === 0 && !loading && !error ? (
        <Card className="flex min-h-60 flex-col items-center justify-center gap-3 text-center">
          <span className="flex size-16 items-center justify-center rounded-[20px] bg-lavender-50 text-lavender-text">
            <FileText size={30} aria-hidden />
          </span>
          <p className="text-lg font-semibold">
            {search ? "No approved quotations match" : "No approved quotations yet"}
          </p>
          <p className="max-w-sm text-sm text-muted">
            Only an approved quotation can be invoiced. You can also start an invoice from scratch.
          </p>
          <LinkButton href="/invoices/new" variant="primary">
            New invoice
          </LinkButton>
        </Card>
      ) : (
        <ul className={`flex flex-col gap-3 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {rows.map((q) => (
            <li
              key={q.id}
              className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[18px] border border-[#E7EAE7] bg-card px-5 py-4"
            >
              <div className="min-w-0 flex-[1_1_14rem]">
                <p className="font-semibold">{q.number}</p>
                <p className="text-sm">{q.customerName}</p>
                <p className="text-xs text-muted">
                  Issued {formatDate(q.issueDate)}
                  {isAdmin ? ` · ${q.createdBy.name}` : ""}
                </p>
              </div>
              <div className="text-right text-sm">
                <p className="text-muted">Subtotal {baht(q.subtotal)}</p>
                <p className="font-semibold">Total {baht(q.total)}</p>
              </div>
              <LinkButton href={`/invoices/from-quotation/${q.id}`} variant="primary">
                Choose
              </LinkButton>
            </li>
          ))}
        </ul>
      )}

      {total > PAGE_SIZE ? (
        <div className="flex items-center justify-end gap-2 text-sm text-muted">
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
      ) : null}
    </div>
  );
}
