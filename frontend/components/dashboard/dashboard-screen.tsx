"use client";

import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { ErrorBanner } from "@/components/doc/error-banner";
import { baht, formatDate, formatDateTime } from "@/components/doc/format";
import { Card, buttonClass, tapArea } from "@/components/doc/ui";
import { PageTitle } from "@/components/page-title";
import type { DocumentStatus } from "@/components/status-badge";
import {
  getDashboard,
  type Dashboard,
  type DashboardMonth,
  type DocType,
  type WaitingDocument,
} from "@/lib/dashboard-api";
import { documentLink, listNotifications, markRead, type AppNotification } from "@/lib/notification-api";
import { useLoad } from "@/lib/use-load";
import { useRealtime } from "@/lib/use-realtime";

const STATUSES: DocumentStatus[] = ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"];

const DOCS: { key: keyof Dashboard["counts"]; label: string; href: string }[] = [
  { key: "quotation", label: "Quotations", href: "/quotations" },
  { key: "invoice", label: "Invoices", href: "/invoices" },
  { key: "receipt", label: "Receipts", href: "/receipts" },
];

const DOC_PATH: Record<DocType, string> = {
  QUOTATION: "/quotations",
  INVOICE: "/invoices",
  RECEIPT: "/receipts",
};

const DOC_LABEL: Record<DocType, string> = {
  QUOTATION: "Quotation",
  INVOICE: "Invoice",
  RECEIPT: "Receipt",
};

// Invoiced is forest and received is lavender, on the stat tiles and the chart alike (DESIGN.md).
const INVOICED = "bg-forest-700";
const RECEIVED = "bg-lavender-600";

const PLAIN_TILE = {
  box: "border-[#E7EAE7] bg-card",
  soft: "text-muted",
  value: "text-forest-900",
};
const INVOICED_TILE = {
  box: "border-transparent bg-linear-to-br from-forest-700 to-forest-900",
  soft: "text-white/90",
  value: "text-white",
};
const RECEIVED_TILE = {
  box: "border-transparent bg-linear-to-br from-lavender-600 to-[#3F31A8]",
  soft: "text-white/90",
  value: "text-white",
};

// Fixed 3-letter names: en-GB's Intl short month is "Sept", which is wider and inconsistent.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLong = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** "2026-12" -> "Dec" (or "December 2026" with `long`). */
function monthLabel(month: string, long = false): string {
  if (!long) return MONTHS[Number(month.slice(5, 7)) - 1] ?? month;
  return monthLong.format(new Date(`${month}-01T00:00:00Z`));
}

export function DashboardScreen() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const { data, error, loading, reload } = useLoad((signal) => getDashboard(signal), "dashboard");
  useRealtime(["QUOTATION", "INVOICE", "RECEIPT"], reload);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <PageTitle>Dashboard</PageTitle>
        <p className="mt-0.5 text-sm text-muted">
          {isAdmin ? "Every document in the company." : "Your documents."}
        </p>
      </div>

      <ErrorBanner error={error} onRetry={reload} />

      {data ? (
        <div
          className={`flex flex-col gap-5 ${loading ? "opacity-60 transition-opacity" : ""}`}
          aria-busy={loading}
        >
          <StatTiles data={data} isAdmin={isAdmin} />
          {/* The status table gets a bit more room than the chart so its 5 columns fit (no sideways scroll). */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <MonthlyChart months={data.monthly} />
            <StatusCounts counts={data.counts} />
          </div>
          {/* Admin: the approval card always sits next to the notifications (empty state at 0),
              so the row is never half empty. A USER has no approval card: notifications span the row. */}
          {isAdmin ? (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <WaitingList docs={data.waitingForApproval ?? []} total={data.pendingApprovals} />
              <LatestNotifications />
            </div>
          ) : (
            <LatestNotifications />
          )}
        </div>
      ) : !error ? (
        <p className="text-sm text-muted" aria-live="polite">
          Loading...
        </p>
      ) : null}
    </div>
  );
}

function StatTiles({ data, isAdmin }: { data: Dashboard; isAdmin: boolean }) {
  const month = monthLabel(data.thisMonth.month, true);
  const tiles = [
    {
      label: "Invoiced this month",
      value: baht(data.thisMonth.invoiced),
      hint: `Approved invoices, ${month}`,
      tone: INVOICED_TILE,
    },
    {
      label: "Received this month",
      value: baht(data.thisMonth.received),
      hint: `Approved receipts, ${month}`,
      tone: RECEIVED_TILE,
    },
    {
      label: "Unpaid balance",
      value: baht(data.unpaidBalance),
      hint: "Approved invoices not yet paid",
      tone: PLAIN_TILE,
    },
    {
      label: "Pending approvals",
      value: String(data.pendingApprovals),
      hint: isAdmin ? "Submitted, waiting for an admin" : "Your documents waiting for an admin",
      tone: PLAIN_TILE,
    },
  ];
  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
      {tiles.map((t) => (
        <li
          key={t.label}
          className={`flex min-w-0 flex-col gap-1 rounded-[22px] border p-4 md:p-5 ${t.tone.box}`}
        >
          <span className={`text-[13px] font-medium ${t.tone.soft}`}>{t.label}</span>
          <span className={`text-xl font-semibold whitespace-nowrap tabular-nums md:text-2xl ${t.tone.value}`}>
            {t.value}
          </span>
          <span className={`text-xs ${t.tone.soft}`}>{t.hint}</span>
        </li>
      ))}
    </ul>
  );
}

function MonthlyChart({ months }: { months: DashboardMonth[] }) {
  const max = Math.max(0, ...months.flatMap((m) => [Number(m.invoiced), Number(m.received)]));
  const height = (value: string) => {
    const n = Number(value);
    if (max === 0 || n <= 0) return "0%";
    return `max(${(n / max) * 100}%, 3px)`; // a small amount stays visible
  };
  return (
    <Card title="Last 6 months" className="min-w-0">
      <div className="mb-3 flex flex-wrap gap-4 text-[13px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className={`size-3 rounded-sm ${INVOICED}`} aria-hidden />
          Invoiced
        </span>
        <span className="flex items-center gap-1.5">
          <span className={`size-3 rounded-sm ${RECEIVED}`} aria-hidden />
          Received
        </span>
      </div>
      {max === 0 ? (
        <p className="mb-2 text-sm text-muted">No approved invoices or receipts in these 6 months yet.</p>
      ) : null}
      <ul className="flex h-48 items-stretch gap-1 border-b border-line sm:gap-2">
        {months.map((m) => (
          <li key={m.month} className="flex min-w-0 flex-1 flex-col justify-end">
            <span className="sr-only">
              {monthLabel(m.month, true)}: invoiced {baht(m.invoiced)}, received {baht(m.received)}
            </span>
            <div className="flex h-full items-end justify-center gap-1" aria-hidden>
              <div
                className={`w-full max-w-6 rounded-t-md ${INVOICED}`}
                style={{ height: height(m.invoiced) }}
                title={`Invoiced ${baht(m.invoiced)}`}
              />
              <div
                className={`w-full max-w-6 rounded-t-md ${RECEIVED}`}
                style={{ height: height(m.received) }}
                title={`Received ${baht(m.received)}`}
              />
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-1 text-center text-[11px] text-muted sm:gap-2 sm:text-xs" aria-hidden>
        {months.map((m) => (
          <span key={m.month} className="min-w-0 flex-1">
            {monthLabel(m.month)}
          </span>
        ))}
      </div>
    </Card>
  );
}

// DESIGN.md "Status colours": the dot colour carries the status; the word stays plain.
const STATUS_DOT: Record<DocumentStatus, { label: string; dot: string }> = {
  DRAFT: { label: "Draft", dot: "#C9CFCB" },
  SUBMITTED: { label: "Submitted", dot: "#F2A81B" },
  APPROVED: { label: "Approved", dot: "#2E9E4F" },
  REJECTED: { label: "Rejected", dot: "#D93A2F" },
};

function StatusLabel({ status }: { status: DocumentStatus }) {
  const s = STATUS_DOT[status];
  return (
    <span className="inline-flex items-center gap-1">
      <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: s.dot }} aria-hidden />
      {s.label}
    </span>
  );
}

const th = "px-1 py-2.5 text-center text-xs font-medium whitespace-nowrap text-[#5F6B66]";
const td = "border-t border-[#EEF0EE] px-1 py-3 text-center text-sm tabular-nums";

/**
 * Never scrolls sideways. Below lg (1024) one block per document type; from lg an
 * equal-width table (about 95 px a column even in the half-width card at 1280).
 */
function StatusCounts({ counts }: { counts: Dashboard["counts"] }) {
  return (
    <Card title="Documents by status" className="min-w-0">
      <ul className="flex flex-col gap-4 lg:hidden">
        {DOCS.map((d) => (
          <li key={d.key}>
            <Link href={d.href} className={`text-sm font-semibold hover:underline ${tapArea}`}>
              {d.label}
            </Link>
            <dl className="mt-2 grid grid-cols-2 gap-2">
              {STATUSES.map((s) => (
                <div
                  key={s}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 rounded-xl bg-[#F4F6F3] px-3 py-2 text-[13px]"
                >
                  <dt className="text-[#5F6B66]">
                    <StatusLabel status={s} />
                  </dt>
                  <dd className="text-sm font-semibold tabular-nums">{counts[d.key][s]}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <table className="hidden w-full table-fixed border-collapse lg:table">
        <thead>
          <tr>
            <th scope="col" className={th}>
              <span className="sr-only">Document</span>
            </th>
            {STATUSES.map((s) => (
              <th key={s} scope="col" className={th}>
                <StatusLabel status={s} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DOCS.map((d) => (
            <tr key={d.key}>
              <th scope="row" className={`${td} text-left text-[13px] font-semibold`}>
                <Link href={d.href} className={`hover:underline ${tapArea}`}>
                  {d.label}
                </Link>
              </th>
              {STATUSES.map((s) => (
                <td key={s} className={td}>
                  {counts[d.key][s]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function WaitingList({ docs, total }: { docs: WaitingDocument[]; total: number }) {
  return (
    <Card title="Waiting for approval" className="min-w-0">
      {docs.length === 0 ? (
        // Same look as the list empty states (icon tile, title, hint); with the card title on top
        // the whole card is about as tall as theirs (min-h-72).
        <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center">
          <span className="flex size-16 items-center justify-center rounded-[20px] bg-lavender-50 text-lavender-text">
            <ClipboardCheck size={30} aria-hidden />
          </span>
          <p className="text-lg font-semibold">Nothing waiting for approval</p>
          <p className="max-w-sm text-sm text-muted">New submissions will appear here.</p>
        </div>
      ) : (
        <>
          <ul className="flex flex-col">
            {docs.map((d) => {
              const href = `${DOC_PATH[d.docType]}/${d.id}`;
              return (
                <li
                  key={`${d.docType}:${d.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#EEF0EE] py-3 first:border-t-0"
                >
                  <div className="min-w-0 flex-1 basis-48">
                    <Link href={href} className={`font-semibold hover:underline ${tapArea}`}>
                      {d.number}
                    </Link>
                    <p className="text-[13px] break-words text-muted">
                      {DOC_LABEL[d.docType]} · {d.owner.name} · Submitted {formatDate(d.submittedAt)}
                    </p>
                  </div>
                  <span className="font-semibold whitespace-nowrap tabular-nums">{baht(d.total)}</span>
                  <Link href={href} className={buttonClass("secondary", "px-3.5")}>
                    View
                  </Link>
                </li>
              );
            })}
          </ul>
          {total > docs.length ? (
            <p className="mt-2 text-xs text-muted">
              The {docs.length} oldest of {total} submitted documents.
            </p>
          ) : null}
        </>
      )}
    </Card>
  );
}

const LATEST = 5;

/**
 * The 5 newest notifications. Opening one goes to its document and marks it read,
 * as on the notifications screen (the link does not wait; a failure leaves it unread).
 * markRead tells the header bell to refetch its count.
 */
function LatestNotifications() {
  const { data, error, reload } = useLoad(
    (signal) => listNotifications({ page: 1, pageSize: LATEST, unread: false }, signal),
    "latest-notifications",
  );
  useRealtime(["QUOTATION", "INVOICE", "RECEIPT"], reload);

  function opened(n: AppNotification) {
    if (!n.readAt) void markRead(n.id).then(reload, () => {});
  }

  const rows = data?.data ?? [];
  return (
    <Card className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Latest notifications</h2>
        <Link href="/notifications" className={`text-[13px] font-semibold text-lavender-text hover:underline ${tapArea}`}>
          See all
        </Link>
      </div>
      {error ? (
        <ErrorBanner error={error} onRetry={reload} />
      ) : !data ? (
        <p className="text-sm text-muted">Loading...</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted">
          No notifications yet. You&apos;ll see one here when a document is submitted, approved or rejected.
        </p>
      ) : (
        <ul className="flex flex-col">
          {rows.map((n) => {
            const unread = n.readAt === null;
            const { href, label } = documentLink(n);
            return (
              <li
                key={n.id}
                className="relative flex items-center gap-3 border-t border-[#EEF0EE] py-3 first:border-t-0"
              >
                <div className="min-w-0 flex-1">
                  <p className={`text-sm leading-snug break-words ${unread ? "font-semibold" : ""}`}>{n.message}</p>
                  <p className="text-xs text-muted">{formatDateTime(n.createdAt)}</p>
                  {/* The ::after stretches the link over the row, so a tap anywhere opens the document. */}
                  <Link
                    href={href}
                    onClick={() => opened(n)}
                    className="text-[13px] font-semibold text-lavender-text outline-none after:absolute after:inset-0 hover:underline focus-visible:after:ring-2 focus-visible:after:ring-lavender-500"
                  >
                    {label}
                  </Link>
                </div>
                {unread ? (
                  <span className="size-2.5 shrink-0 rounded-full bg-lavender-500">
                    <span className="sr-only">Unread</span>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
