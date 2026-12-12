"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { DeleteDialog } from "@/components/doc/delete-dialog";
import { ErrorBanner } from "@/components/doc/error-banner";
import { baht, formatDate, formatQty } from "@/components/doc/format";
import { RejectDialog } from "@/components/doc/reject-dialog";
import { StatusBanner } from "@/components/doc/status-banner";
import { Button, Card, LinkButton } from "@/components/doc/ui";
import { InvoicePayments } from "@/components/invoice/invoice-payments";
import { DownloadPdfButton } from "@/components/pdf/download-pdf-button";
import { StatusBadge } from "@/components/status-badge";
import { invoiceActions } from "@/lib/invoice-actions";
import {
  approveInvoice,
  deleteInvoice,
  getInvoice,
  rejectInvoice,
  submitInvoice,
  type Invoice,
} from "@/lib/invoice-api";
import { toCents } from "@/lib/money";
import { useLoad } from "@/lib/use-load";
import { useRealtime } from "@/lib/use-realtime";

export function InvoiceDetail({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const { data: invoice, error, reload } = useLoad((signal) => getInvoice(id, signal), id);
  useRealtime(["INVOICE", "RECEIPT"], reload); // Receipts change what is paid.
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [rejecting, setRejecting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!invoice) {
    return (
      <div className="flex flex-col gap-4">
        <Breadcrumb label="Invoice" />
        {error ? <ErrorBanner error={error} onRetry={reload} /> : <p className="text-muted">Loading...</p>}
      </div>
    );
  }

  const can = invoiceActions(invoice, user);
  // POST /receipt allows the owner and any admin; the receipt always belongs to the owner (D25).
  const canRecordPayment =
    invoice.status === "APPROVED" &&
    (toCents(invoice.remainingAmount) ?? 0) > 0 &&
    (can.isOwner || user?.role === "ADMIN");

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
        <Breadcrumb label={invoice.number} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[30px] font-semibold text-forest-900">{invoice.number}</h1>
          <StatusBadge status={invoice.status} />
        </div>
        <p className="text-sm text-muted">
          {invoice.customerName} · due {formatDate(invoice.dueDate)}
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2.5">
        {canRecordPayment ? (
          <LinkButton href={`/receipts/new?invoiceId=${id}`} variant="primary">
            <Plus size={18} aria-hidden />
            Record payment
          </LinkButton>
        ) : null}
        {can.canSubmit ? (
          <Button variant="primary" disabled={busy} onClick={() => void run(() => submitInvoice(id))}>
            <Send size={18} aria-hidden />
            Submit for approval
          </Button>
        ) : null}
        {can.canApprove ? (
          <Button variant="approve" disabled={busy} onClick={() => void run(() => approveInvoice(id))}>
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
          <LinkButton href={`/invoices/${id}/edit`}>
            <Pencil size={18} aria-hidden />
            Edit
          </LinkButton>
        ) : null}
        <DownloadPdfButton kind="invoice" id={id} />
        {can.canDelete ? (
          <Button variant="delete" disabled={busy} onClick={() => setDeleting(true)}>
            <Trash2 size={18} aria-hidden />
            Delete
          </Button>
        ) : null}
      </div>

      <ErrorBanner error={actionError} onRetry={reload} />
      <StatusBanner doc={invoice} isOwner={can.isOwner} />

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_34rem] flex-col gap-5">
          {invoice.status === "APPROVED" ? <InvoicePayments invoice={invoice} /> : null}
          <Card>
            <div className="mb-5">
              <p className="mb-1.5 text-xs font-semibold tracking-wider text-muted">BILL TO</p>
              <p className="text-[15px] font-semibold">{invoice.customerName}</p>
              <p className="mt-0.5 text-[13px] leading-relaxed whitespace-pre-line text-muted">
                {[
                  invoice.customerAddress,
                  invoice.customerTaxId ? `Tax ID ${invoice.customerTaxId}` : null,
                  invoice.customerContact,
                ]
                  .filter(Boolean)
                  .join("\n")}
              </p>
            </div>
            <ItemsTable invoice={invoice} />
            <Totals invoice={invoice} />
          </Card>
        </div>

        <aside className="flex min-w-0 flex-[1_1_18rem] flex-col gap-4">
          <Card title="Details">
            <Row label="From quotation" value={invoice.quotationNumber ?? "-"} />
            <Row label="Created by" value={invoice.createdBy.name} />
            <Row label="Issued" value={formatDate(invoice.issueDate)} />
            <Row label="Due" value={formatDate(invoice.dueDate)} />
            <Row label="Terms" value={invoice.paymentTerms} />
          </Card>
          {invoice.notes ? (
            <Card title="Notes">
              <p className="text-sm leading-relaxed whitespace-pre-line">{invoice.notes}</p>
            </Card>
          ) : null}
        </aside>
      </div>

      {rejecting ? (
        <RejectDialog
          number={invoice.number}
          ownerName={invoice.createdBy.name}
          onClose={() => setRejecting(false)}
          onReject={async (reason) => {
            await rejectInvoice(id, reason);
            setRejecting(false);
            reload();
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteDialog
          title={`Delete ${invoice.number}?`}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteInvoice(id);
            router.replace("/invoices");
          }}
        >
          This draft and its {invoice.items.length} {invoice.items.length === 1 ? "line" : "lines"}{" "}
          will be removed. You can&apos;t undo this. The activity log keeps a record.
        </DeleteDialog>
      ) : null}
    </div>
  );
}

function Breadcrumb({ label }: { label: string }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
      <Link href="/invoices" className="font-medium text-lavender-text hover:underline">
        Invoices
      </Link>{" "}
      <span aria-hidden>/</span> {label}
    </nav>
  );
}

const th = "bg-[#F4F6F3] px-3.5 py-3 text-left text-[13px] font-medium text-[#5F6B66]";
const td = "border-b border-[#EEF0EE] px-3.5 py-3.5 text-sm align-top";

function ItemsTable({ invoice }: { invoice: Invoice }) {
  return (
    <div className="overflow-x-auto rounded-[14px]">
      <table className="w-full min-w-[34rem] border-separate border-spacing-0">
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
          {invoice.items.map((item) => (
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
  );
}

function Totals({ invoice }: { invoice: Invoice }) {
  return (
    <div className="mt-4 flex justify-end">
      <dl className="w-80 max-w-full text-sm">
        <div className="flex justify-between py-1.5">
          <dt className="text-muted">Subtotal</dt>
          <dd>{baht(invoice.subtotal)}</dd>
        </div>
        <div className="flex justify-between py-1.5">
          <dt className="text-muted">VAT {formatQty(invoice.vatRate)}%</dt>
          <dd>{baht(invoice.vatAmount)}</dd>
        </div>
        <div className="mt-1.5 flex justify-between border-t border-[#EEF0EE] pt-3 text-lg font-semibold text-forest-900">
          <dt>Total</dt>
          <dd>{baht(invoice.total)}</dd>
        </div>
      </dl>
    </div>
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
