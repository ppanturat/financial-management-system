"use client";

import Link from "next/link";
import { useState } from "react";
import { History } from "lucide-react";
import { ErrorBanner } from "@/components/doc/error-banner";
import { formatDateTime } from "@/components/doc/format";
import { Card, Field, buttonClass, inputClass, tapArea } from "@/components/doc/ui";
import { PageTitle } from "@/components/page-title";
import { listActivityLogs, type ActivityLog, type DocType } from "@/lib/activity-logs-api";
import { useLoad } from "@/lib/use-load";
import { listUsers } from "@/lib/users-api";

const PAGE_SIZE = 20;

const DOC_FILTERS: { value: DocType | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "QUOTATION", label: "Quotations" },
  { value: "INVOICE", label: "Invoices" },
  { value: "RECEIPT", label: "Receipts" },
];

const ACTION_LABELS: Record<string, string> = {
  CREATE: "Created",
  UPDATE: "Edited",
  DELETE: "Deleted",
  SUBMIT: "Submitted",
  APPROVE: "Approved",
  REJECT: "Rejected",
  LOGIN: "Signed in",
  USER_CREATE: "Added a user",
  USER_UPDATE: "Changed a user",
};

const actionLabel = (action: string) => ACTION_LABELS[action] ?? action;

/** "SUBMITTED" -> "Submitted" */
const sentence = (word: string) => word.charAt(0) + word.slice(1).toLowerCase();

const text = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : typeof value === "number" ? String(value) : null;

function docHref(log: ActivityLog): string | null {
  if (!log.docId || !log.docNumber) return null;
  if (log.docType === "QUOTATION") return `/quotations/${log.docId}`;
  if (log.docType === "INVOICE") return `/invoices/${log.docId}`;
  if (log.docType === "RECEIPT") return `/receipts/${log.docId}`;
  return null;
}

/** One readable line from `details`; the shapes are in docs/api.md. */
function describeDetails(log: ActivityLog): string {
  const d = log.details ?? {};
  const parts: string[] = [];
  const from = text(d.from);
  const to = text(d.to);
  if (from && to) parts.push(`${sentence(from)} → ${sentence(to)}`);
  const reason = text(d.reason);
  if (reason) parts.push(`Reason: ${reason}`);
  const quotationNumber = text(d.quotationNumber);
  if (quotationNumber) {
    const percent = text(d.percent);
    parts.push(`From ${quotationNumber}${percent ? ` (${percent}%)` : ""}`);
  }
  const email = text(d.email);
  if (log.action === "USER_CREATE" && email) {
    const role = text(d.role);
    parts.push(role ? `${email} · ${sentence(role)}` : email);
  }
  if (Array.isArray(d.changed) && d.changed.length > 0) {
    parts.push(`Changed: ${d.changed.map(String).join(", ")}`);
  }
  return parts.join(" · ");
}

function DocCell({ log }: { log: ActivityLog }) {
  if (!log.docType) return <span className="text-muted">—</span>;
  const href = docHref(log);
  if (href) {
    return (
      <Link href={href} className={`font-semibold text-lavender-text underline-offset-2 hover:underline ${tapArea}`}>
        {log.docNumber}
      </Link>
    );
  }
  if (log.docNumber) return <span className="font-semibold">{log.docNumber}</span>;
  // Deleted: the number lives on in the log details.
  const old = text(log.details?.number);
  return (
    <span className="text-muted">
      {old ?? "Unknown"} <span className="text-xs">(deleted)</span>
    </span>
  );
}

export function ActivityLogsScreen() {
  const [docType, setDocType] = useState<DocType | "">("");
  const [actorId, setActorId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const users = useLoad((signal) => listUsers({ page: 1, pageSize: 100 }, signal), "users");
  const { data, error, loading, reload } = useLoad(
    (signal) => listActivityLogs({ page, pageSize: PAGE_SIZE, docType, actorId, from, to }, signal),
    `${page}|${docType}|${actorId}|${from}|${to}`,
  );

  const rows = data?.data ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = docType !== "" || actorId !== "" || from !== "" || to !== "";

  // Every filter change starts again at page 1.
  function filter(apply: () => void) {
    apply();
    setPage(1);
  }

  function clearFilters() {
    setDocType("");
    setActorId("");
    setFrom("");
    setTo("");
    setPage(1);
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <PageTitle>Activity logs</PageTitle>
        <p className="mt-0.5 text-sm text-muted">Who did what, and when. Newest first.</p>
      </div>

      <div className="flex flex-col gap-3">
        <div role="group" aria-label="Filter by document type" className="flex flex-wrap gap-2">
          {DOC_FILTERS.map((f) => {
            const on = docType === f.value;
            return (
              <button
                key={f.value || "all"}
                type="button"
                aria-pressed={on}
                onClick={() => filter(() => setDocType(f.value))}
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
        <div className="grid gap-3 sm:grid-cols-3 lg:max-w-3xl">
          <Field label="User" htmlFor="log-user">
            <select
              id="log-user"
              value={actorId}
              onChange={(e) => filter(() => setActorId(e.target.value))}
              className={`${inputClass()} h-11`}
            >
              <option value="">Everyone</option>
              {(users.data?.data ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </Field>
          <Field label="From" htmlFor="log-from">
            <input
              id="log-from"
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => filter(() => setFrom(e.target.value))}
              className={`${inputClass()} h-11`}
            />
          </Field>
          <Field label="To" htmlFor="log-to">
            <input
              id="log-to"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => filter(() => setTo(e.target.value))}
              className={`${inputClass()} h-11`}
            />
          </Field>
        </div>
        {filtered ? (
          <button type="button" onClick={clearFilters} className={buttonClass("secondary", "self-start")}>
            Clear filters
          </button>
        ) : null}
      </div>

      <ErrorBanner error={users.error} onRetry={users.reload} />
      <ErrorBanner error={error} onRetry={reload} />

      {rows.length === 0 && !loading && !error ? (
        <Card className="flex min-h-72 flex-col items-center justify-center gap-3 text-center">
          <span className="flex size-16 items-center justify-center rounded-[20px] bg-lavender-50 text-lavender-text">
            <History size={30} aria-hidden />
          </span>
          <p className="text-lg font-semibold">{filtered ? "No activity matches" : "No activity yet"}</p>
          <p className="max-w-sm text-sm text-muted">
            {filtered
              ? "Try another user, document type or date range."
              : "Actions on documents and users will show up here."}
          </p>
          {filtered ? (
            <button type="button" onClick={clearFilters} className={buttonClass("secondary")}>
              Clear filters
            </button>
          ) : null}
        </Card>
      ) : (
        <div className={loading ? "opacity-60 transition-opacity" : ""} aria-busy={loading}>
          <DesktopTable rows={rows} />
          <MobileCards rows={rows} />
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

const th =
  "bg-[#F4F6F3] px-3.5 py-3 text-left text-[13px] font-medium text-[#5F6B66] first:rounded-tl-[14px] last:rounded-tr-[14px]";
const td = "border-b border-[#EEF0EE] px-3.5 py-3.5 align-top text-sm";

function DesktopTable({ rows }: { rows: ActivityLog[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="hidden overflow-x-auto rounded-[22px] border border-[#E7EAE7] bg-card xl:block">
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th scope="col" className={th}>Date</th>
            <th scope="col" className={th}>User</th>
            <th scope="col" className={th}>Action</th>
            <th scope="col" className={th}>Document</th>
            <th scope="col" className={th}>Details</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((log) => (
            <tr key={log.id}>
              <td className={`${td} whitespace-nowrap tabular-nums`}>{formatDateTime(log.createdAt)}</td>
              <td className={td}>
                <span className="block font-semibold">{log.actor.name}</span>
                <span className="block text-xs break-all text-muted">{log.actor.email}</span>
              </td>
              <td className={`${td} whitespace-nowrap`}>{actionLabel(log.action)}</td>
              <td className={`${td} whitespace-nowrap`}>
                <DocCell log={log} />
              </td>
              <td className={`${td} break-words text-[#3C4843]`}>{describeDetails(log) || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MobileCards({ rows }: { rows: ActivityLog[] }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2 xl:hidden">
      {rows.map((log) => {
        const details = describeDetails(log);
        return (
          <li
            key={log.id}
            className="flex flex-col gap-1.5 rounded-[18px] border border-[#E7EAE7] bg-card px-4 py-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{actionLabel(log.action)}</span>
              {log.docType ? <DocCell log={log} /> : null}
            </div>
            <p className="text-sm">
              {log.actor.name} <span className="break-all text-muted">· {log.actor.email}</span>
            </p>
            {details ? <p className="text-sm text-[#3C4843]">{details}</p> : null}
            <p className="text-xs text-muted tabular-nums">{formatDateTime(log.createdAt)}</p>
          </li>
        );
      })}
    </ul>
  );
}
