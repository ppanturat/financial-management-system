"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Pencil, Send, Trash2, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { DeleteDialog } from "@/components/doc/delete-dialog";
import { ErrorBanner } from "@/components/doc/error-banner";
import { baht, formatDate } from "@/components/doc/format";
import { RejectDialog } from "@/components/doc/reject-dialog";
import { StatusBanner } from "@/components/doc/status-banner";
import { Button, Card, LinkButton, tapArea } from "@/components/doc/ui";
import { DownloadPdfButton } from "@/components/pdf/download-pdf-button";
import { StatusBadge } from "@/components/status-badge";
import { ApiError } from "@/lib/api";
import { invoiceActions } from "@/lib/invoice-actions";
import { getInvoice } from "@/lib/invoice-api";
import { centsToString, toCents } from "@/lib/money";
import {
  approveReceipt,
  deleteReceipt,
  getReceipt,
  methodLabel,
  rejectReceipt,
  submitReceipt,
  type Receipt,
} from "@/lib/receipt-api";
import { useLoad } from "@/lib/use-load";
import { useRealtime } from "@/lib/use-realtime";

export function ReceiptDetail({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const { data: receipt, error, reload } = useLoad((signal) => getReceipt(id, signal), id);
  useRealtime(["RECEIPT"], reload);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [rejecting, setRejecting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!receipt || (error instanceof ApiError && error.status === 404)) {
    return (
      <div className="flex flex-col gap-4">
        <Breadcrumb label="Receipt" />
        {error ? <ErrorBanner error={error} onRetry={reload} /> : <p className="text-muted">Loading...</p>}
      </div>
    );
  }

  // Receipts follow the same owner and admin rules as invoices.
  const can = invoiceActions(receipt, user);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      reload();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <Breadcrumb label={receipt.number} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[30px] font-semibold text-forest-900">{receipt.number}</h1>
          <StatusBadge status={receipt.status} />
        </div>
        <p className="text-sm text-muted">
          {receipt.customerName} · for{" "}
          <Link
            href={`/invoices/${receipt.invoiceId}`}
            className={`font-medium text-lavender-text hover:underline ${tapArea}`}
          >
            {receipt.invoiceNumber}
          </Link>
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2.5">
        {can.canSubmit ? (
          <Button variant="primary" disabled={busy} onClick={() => void run(() => submitReceipt(id))}>
            <Send size={18} aria-hidden />
            Submit for approval
          </Button>
        ) : null}
        {can.canApprove ? (
          <Button variant="approve" disabled={busy} onClick={() => void run(() => approveReceipt(id))}>
            <Check size={18} aria-hidden />
            Approve
          </Button>
        ) : null}
        {can.canReject ? (
          <Button variant="reject" disabled={busy} onClick={() => setRejecting(true)}>
            <X size={18} aria-hidden />
            Reject
          </Button>
        ) : null}
        {can.canEdit ? (
          <LinkButton href={`/receipts/${id}/edit`}>
            <Pencil size={18} aria-hidden />
            Edit
          </LinkButton>
        ) : null}
        <DownloadPdfButton kind="receipt" id={id} />
        {can.canDelete ? (
          <Button variant="delete" disabled={busy} onClick={() => setDeleting(true)}>
            <Trash2 size={18} aria-hidden />
            Delete
          </Button>
        ) : null}
      </div>

      <ErrorBanner error={actionError} onRetry={reload} />
      <StatusBanner doc={receipt} isOwner={can.isOwner} />

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_34rem] flex-col gap-5">
          <Card>
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex-1">
                <p className="text-sm text-muted">Amount received</p>
                <p className="text-[34px] font-semibold text-forest-900">{baht(receipt.amount)}</p>
              </div>
              <p className="rounded-xl bg-[#F4F6F3] px-3.5 py-2 text-sm">
                {methodLabel(receipt.paymentMethod)}
                {receipt.transactionRef ? ` · ${receipt.transactionRef}` : ""}
              </p>
            </div>
            <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4">
              <div>
                <p className="mb-1.5 text-xs font-semibold tracking-wider text-muted">RECEIVED FROM</p>
                <p className="text-[15px] font-semibold">{receipt.customerName}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed whitespace-pre-line text-muted">
                  {[
                    receipt.customerAddress,
                    receipt.customerTaxId ? `Tax ID ${receipt.customerTaxId}` : null,
                    receipt.customerContact,
                  ]
                    .filter(Boolean)
                    .join("\n")}
                </p>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold tracking-wider text-muted">PAYMENT</p>
                <p className="text-[15px] font-semibold">Paid on {formatDate(receipt.paymentDate)}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
                  Receipt date {formatDate(receipt.receiptDate)}
                  <br />
                  Received by {receipt.receivedBy ?? "-"}
                </p>
              </div>
            </div>
          </Card>
          <InvoiceProgress key={`${receipt.status}|${receipt.amount}`} receipt={receipt} />
        </div>

        <aside className="flex min-w-0 flex-[1_1_18rem] flex-col gap-4">
          <Card title="Details">
            <Row label="Created by" value={receipt.createdBy.name} />
            <Row label="Approved by" value={receipt.approvedBy?.name ?? "-"} />
            <Row label="Approved on" value={receipt.approvedAt ? formatDate(receipt.approvedAt) : "-"} />
          </Card>
        </aside>
      </div>

      {rejecting ? (
        <RejectDialog
          number={receipt.number}
          ownerName={receipt.createdBy.name}
          onClose={() => setRejecting(false)}
          onReject={async (reason) => {
            await rejectReceipt(id, reason);
            setRejecting(false);
            reload();
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteDialog
          title={`Delete ${receipt.number}?`}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteReceipt(id);
            router.replace(`/invoices/${receipt.invoiceId}`);
          }}
        >
          This receipt for {baht(receipt.amount)} will be removed. You can&apos;t undo this. The activity log
          keeps a record.
        </DeleteDialog>
      ) : null}
    </div>
  );
}

function Breadcrumb({ label }: { label: string }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
      <Link href="/receipts" className={`font-medium text-lavender-text hover:underline ${tapArea}`}>
        Receipts
      </Link>{" "}
      <span aria-hidden>/</span> {label}
    </nav>
  );
}

/** What this receipt means for its invoice: paid and unpaid, now or once it is approved. */
function InvoiceProgress({ receipt }: { receipt: Receipt }) {
  const { data: invoice, error, reload } = useLoad(
    (signal) => getInvoice(receipt.invoiceId, signal),
    receipt.invoiceId,
  );
  useRealtime(["INVOICE", "RECEIPT"], reload);
  if (!invoice) {
    return error ? <ErrorBanner error={error} onRetry={reload} /> : null;
  }

  const waiting = receipt.status === "DRAFT" || receipt.status === "SUBMITTED";
  const total = toCents(invoice.total) ?? 0;
  const paid = (toCents(invoice.paidAmount) ?? 0) + (waiting ? (toCents(receipt.amount) ?? 0) : 0);
  const unpaid = Math.max(0, total - paid);
  const percent = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">
          Invoice{" "}
          <Link href={`/invoices/${invoice.id}`} className={`text-lavender-text hover:underline ${tapArea}`}>
            {invoice.number}
          </Link>
        </h2>
        <span className="text-sm text-muted">Total {baht(invoice.total)}</span>
      </div>
      <div
        className="mt-3 h-2.5 rounded-full bg-[#EEF0EE]"
        role="progressbar"
        aria-label="Paid"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div
          className="h-2.5 rounded-full bg-linear-to-r from-lavender-500 to-lavender-600"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-2 text-[13px] text-muted">
        {waiting ? "Once approved: " : ""}
        {baht(centsToString(paid))} paid, {baht(centsToString(unpaid))} left.
        {receipt.status === "REJECTED" ? " This rejected receipt is not counted." : ""}
      </p>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <span className="text-muted">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
