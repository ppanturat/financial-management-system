"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell, Check, Clock, X } from "lucide-react";
import { ErrorBanner } from "@/components/doc/error-banner";
import { formatDateTime } from "@/components/doc/format";
import { Button, Card, buttonClass } from "@/components/doc/ui";
import { PageTitle } from "@/components/page-title";
import {
  countNotifications,
  documentLink,
  listNotifications,
  markAllRead,
  markRead,
  type AppNotification,
} from "@/lib/notification-api";
import { useLoad } from "@/lib/use-load";
import { useRealtime } from "@/lib/use-realtime";

const PAGE_SIZE = 20;

// Same colours as the status badges (DESIGN.md, Status colours).
const looks = {
  SUBMITTED: { icon: Clock, tile: "bg-[#FFEFCC] text-[#9A5B00]" },
  APPROVED: { icon: Check, tile: "bg-[#E1F4E3] text-[#1D6B33]" },
  REJECTED: { icon: X, tile: "bg-danger-bg text-danger" },
} as const;

export function NotificationList() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  // The list gives the total of the open tab; one small request gives the other tab's.
  const { data, error, loading, reload } = useLoad(
    async (signal) => {
      const [list, other] = await Promise.all([
        listNotifications({ page, pageSize: PAGE_SIZE, unread: unreadOnly }, signal),
        countNotifications(!unreadOnly, signal),
      ]);
      return {
        list,
        all: unreadOnly ? other : list.total,
        unread: unreadOnly ? list.total : other,
      };
    },
    `${unreadOnly}|${page}`,
  );
  useRealtime(["QUOTATION", "INVOICE", "RECEIPT"], reload);

  const rows = data?.list.data ?? [];
  const total = data?.list.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Reading the last row of the last unread page leaves that page empty: step back.
  if (data && !loading && !error && page > pages) setPage(pages);

  function showTab(unread: boolean) {
    setUnreadOnly(unread);
    setPage(1);
    setActionError(null);
  }

  /** Runs a mark-read call, then reloads so the list and counts match the server. */
  async function mark(action: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await action();
    } catch (e) {
      setActionError(e);
    } finally {
      setBusy(false);
      reload();
    }
  }

  /** Opening a document marks it read. The link does not wait, and a failure leaves it unread. */
  function opened(n: AppNotification) {
    if (!n.readAt) void markRead(n.id).then(reload, () => {});
  }

  const tabs = [
    { unread: false, label: "All", count: data?.all },
    { unread: true, label: "Unread", count: data?.unread },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <PageTitle>Notifications</PageTitle>
        <p className="mt-0.5 text-sm text-muted">Newest first. Opening one marks it as read.</p>
      </div>

      <ErrorBanner error={error} onRetry={reload} />
      <ErrorBanner error={actionError} />

      <section
        aria-label="Notifications"
        className="flex flex-col gap-3 md:gap-0 md:overflow-hidden md:rounded-[22px] md:border md:border-[#E7EAE7] md:bg-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 md:gap-3 md:px-4 md:pt-4 md:pb-3">
          <div
            role="group"
            aria-label="Filter notifications"
            className="flex gap-2 md:gap-1 md:rounded-xl md:bg-[#F4F6F3] md:p-1"
          >
            {tabs.map((t) => {
              const on = unreadOnly === t.unread;
              return (
                <button
                  key={t.label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => showTab(t.unread)}
                  className={`min-h-11 rounded-full border px-4 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-lavender-500 md:rounded-[9px] md:border-0 md:text-sm ${
                    on
                      ? "border-transparent bg-linear-to-br from-lime-300 to-lime-500 font-semibold text-forest-900 md:bg-card md:bg-none md:shadow-sm"
                      : "border-line bg-card text-[#5F6B66] md:bg-transparent"
                  }`}
                >
                  {t.count === undefined ? t.label : `${t.label} ${t.count}`}
                </button>
              );
            })}
          </div>
          <Button
            disabled={busy || loading || !data?.unread}
            onClick={() =>
              void mark(async () => {
                await markAllRead();
                setPage(1);
              })
            }
          >
            <Check size={18} aria-hidden />
            Mark all as read
          </Button>
        </div>

        {rows.length === 0 ? (
          loading ? (
            <p className="p-8 text-center text-sm text-muted">Loading...</p>
          ) : error ? null : (
            <Card className="flex min-h-72 flex-col items-center justify-center gap-3 text-center md:rounded-none md:border-0">
              <span className="flex size-16 items-center justify-center rounded-[20px] bg-lavender-50 text-lavender-text">
                <Bell size={30} aria-hidden />
              </span>
              <p className="text-lg font-semibold">
                {unreadOnly ? "No unread notifications" : "No notifications yet"}
              </p>
              <p className="max-w-sm text-sm text-muted">
                {unreadOnly
                  ? "You're all caught up."
                  : "You'll see one here when a document is submitted, approved or rejected."}
              </p>
              {unreadOnly ? (
                <button type="button" onClick={() => showTab(false)} className={buttonClass("secondary")}>
                  Show all
                </button>
              ) : null}
            </Card>
          )
        ) : (
          <div className={loading ? "opacity-60 transition-opacity" : ""} aria-busy={loading}>
            {splitByDay(rows).map((group) => (
              <div key={group.label}>
                <h2 className="py-2 text-xs font-semibold tracking-wide text-muted uppercase md:bg-[#F4F6F3] md:px-4">
                  {group.label}
                </h2>
                <ul className="flex flex-col gap-2 md:gap-0">
                  {group.rows.map((n) => (
                    <Row
                      key={n.id}
                      notification={n}
                      time={group.label === "Today" ? formatDateTime(n.createdAt).slice(11) : formatDateTime(n.createdAt)}
                      busy={busy}
                      onOpen={() => opened(n)}
                      onMarkRead={() => void mark(() => markRead(n.id))}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {total > PAGE_SIZE ? (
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

      <p className="text-xs text-muted">
        Admins get a note when someone submits. The document&apos;s owner gets one when it&apos;s approved or
        rejected.
      </p>
    </div>
  );
}

/** Today and Earlier by Bangkok date (D16). The API already sends newest first. */
function splitByDay(rows: AppNotification[]) {
  const today = formatDateTime(new Date().toISOString()).slice(0, 10);
  const isToday = (n: AppNotification) => formatDateTime(n.createdAt).startsWith(today);
  return [
    { label: "Today", rows: rows.filter(isToday) },
    { label: "Earlier", rows: rows.filter((n) => !isToday(n)) },
  ].filter((group) => group.rows.length > 0);
}

function Row({
  notification: n,
  time,
  busy,
  onOpen,
  onMarkRead,
}: {
  notification: AppNotification;
  time: string;
  busy: boolean;
  onOpen: () => void;
  onMarkRead: () => void;
}) {
  const unread = n.readAt === null;
  const { icon: Icon, tile } = looks[n.type];
  const { href, label } = documentLink(n);
  return (
    <li
      className={`relative flex items-center gap-3 rounded-2xl border px-3.5 py-3 md:gap-3.5 md:rounded-none md:border-0 md:border-b md:border-[#EEF0EE] md:px-4 md:py-3.5 ${
        unread ? "border-[#E7EAE7] bg-card md:bg-[#FBFAFF]" : "border-transparent md:bg-card"
      }`}
    >
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tile}`}>
        <Icon size={20} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm leading-snug break-words ${unread ? "font-semibold" : ""}`}>{n.message}</p>
        <p className="text-xs text-muted">{time}</p>
        {/* The ::after stretches this link over the whole row, so a tap anywhere opens the document. */}
        <Link
          href={href}
          onClick={onOpen}
          className="text-[13px] font-semibold text-lavender-text outline-none after:absolute after:inset-0 hover:underline focus-visible:after:ring-2 focus-visible:after:ring-lavender-500 focus-visible:after:ring-inset"
        >
          {label}
        </Link>
      </div>
      {unread ? (
        <>
          <span className="size-2.5 shrink-0 rounded-full bg-lavender-500">
            <span className="sr-only">Unread</span>
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={onMarkRead}
            aria-label={`Mark as read: ${n.message}`}
            title="Mark as read"
            className={`${buttonClass("secondary", "relative z-10 w-11 shrink-0")} px-0!`}
          >
            <Check size={18} aria-hidden />
          </button>
        </>
      ) : null}
    </li>
  );
}
