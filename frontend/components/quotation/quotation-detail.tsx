"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, FilePlus2, Pencil, Send, Trash2, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { DeleteDialog } from "@/components/doc/delete-dialog";
import { ErrorBanner } from "@/components/doc/error-banner";
import { baht, formatDate, formatQty } from "@/components/doc/format";
import { RejectDialog } from "@/components/doc/reject-dialog";
import { Banner, Button, Card, LinkButton } from "@/components/doc/ui";
import { DownloadPdfButton } from "@/components/pdf/download-pdf-button";
import { StatusBadge } from "@/components/status-badge";
import { quotationActions } from "@/lib/quotation-actions";
import {
  approveQuotation,
  deleteQuotation,
  getQuotation,
  rejectQuotation,
  submitQuotation,
  type Quotation,
} from "@/lib/quotation-api";
import { useLoad } from "@/lib/use-load";
import { useRealtime } from "@/lib/use-realtime";

export function QuotationDetail({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const { data: quotation, error, reload } = useLoad((signal) => getQuotation(id, signal), id);
  useRealtime(["QUOTATION"], reload);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [rejecting, setRejecting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!quotation) {
    return (
      <div className="flex flex-col gap-4">
        <Breadcrumb label="Quotation" />
        {error ? <ErrorBanner error={error} onRetry={reload} /> : <p className="text-muted">Loading...</p>}
      </div>
    );
  }

  const can = quotationActions(quotation, user);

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
        <Breadcrumb label={quotation.number} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[30px] font-semibold text-forest-900">{quotation.number}</h1>
          <StatusBadge status={quotation.status} />
        </div>
        <p className="text-sm text-muted">
          {quotation.customerName} · valid until {formatDate(quotation.validUntil)}
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2.5">
        {can.canSubmit ? (
          <Button variant="primary" disabled={busy} onClick={() => void run(() => submitQuotation(id))}>
            <Send size={18} aria-hidden />
            Submit for approval
          </Button>
        ) : null}
        {can.canApprove ? (
          <Button variant="approve" disabled={busy} onClick={() => void run(() => approveQuotation(id))}>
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
        {can.canCreateInvoice ? (
          // Links to B's from-quotation screen. Whether this quotation still has room for an
          // invoice is the backend's call (D22 pending), so we don't read quotation.invoice here.
          <LinkButton href={`/invoices/from-quotation/${id}`} variant="primary">
            <FilePlus2 size={18} aria-hidden />
            Create invoice
          </LinkButton>
        ) : null}
        {can.canEdit ? (
          <LinkButton href={`/quotations/${id}/edit`}>
            <Pencil size={18} aria-hidden />
            Edit
          </LinkButton>
        ) : null}
        <DownloadPdfButton kind="quotation" id={id} />
        {can.canDelete ? (
          <Button variant="delete" disabled={busy} onClick={() => setDeleting(true)}>
            <Trash2 size={18} aria-hidden />
            Delete
          </Button>
        ) : null}
      </div>

      <ErrorBanner error={actionError} onRetry={reload} />
      <StatusBanner quotation={quotation} isOwner={can.isOwner} />

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_34rem] flex-col gap-5">
          <Card>
            <div className="mb-5">
              <p className="mb-1.5 text-xs font-semibold tracking-wider text-muted">PREPARED FOR</p>
              <p className="text-[15px] font-semibold">{quotation.customerName}</p>
              <p className="mt-0.5 text-[13px] leading-relaxed whitespace-pre-line text-muted">
                {[
                  quotation.customerAddress,
                  quotation.customerTaxId ? `Tax ID ${quotation.customerTaxId}` : null,
                  quotation.customerContact,
                ]
                  .filter(Boolean)
                  .join("\n")}
              </p>
            </div>
            <ItemsTable quotation={quotation} />
            <Totals quotation={quotation} />
          </Card>
        </div>

        <aside className="flex min-w-0 flex-[1_1_18rem] flex-col gap-4">
          <Card title="Details">
            <Row label="Created by" value={quotation.createdBy.name} />
            <Row label="Issued" value={formatDate(quotation.issueDate)} />
            <Row label="Valid until" value={formatDate(quotation.validUntil)} />
          </Card>
          {quotation.notes ? (
            <Card title="Notes">
              <p className="text-sm leading-relaxed whitespace-pre-line">{quotation.notes}</p>
            </Card>
          ) : null}
        </aside>
      </div>

      {rejecting ? (
        <RejectDialog
          number={quotation.number}
          ownerName={quotation.createdBy.name}
          onClose={() => setRejecting(false)}
          onReject={async (reason) => {
            await rejectQuotation(id, reason);
            setRejecting(false);
            reload();
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteDialog
          title={`Delete ${quotation.number}?`}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteQuotation(id);
            router.replace("/quotations");
          }}
        >
          This draft and its {quotation.items.length} {quotation.items.length === 1 ? "line" : "lines"}{" "}
          will be removed. You can&apos;t undo this. The activity log keeps a record.
        </DeleteDialog>
      ) : null}
    </div>
  );
}

function Breadcrumb({ label }: { label: string }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
      <Link href="/quotations" className="font-medium text-lavender-text hover:underline">
        Quotations
      </Link>{" "}
      <span aria-hidden>/</span> {label}
    </nav>
  );
}

function StatusBanner({ quotation, isOwner }: { quotation: Quotation; isOwner: boolean }) {
  if (quotation.status === "REJECTED") {
    return (
      <Banner tone="error">
        <b>Rejected.</b> Reason: {quotation.rejectReason ?? "none given"}.{" "}
        {isOwner
          ? "Fix it and submit it again."
          : `Only ${quotation.createdBy.name} can fix it and submit it again.`}
      </Banner>
    );
  }
  if (quotation.status === "SUBMITTED") {
    return (
      <Banner tone="warn">
        Waiting for an admin to decide. Editing is locked until they do.
      </Banner>
    );
  }
  if (quotation.status === "APPROVED") {
    return (
      <Banner tone="success">
        Approved{quotation.approvedBy ? <> by <b>{quotation.approvedBy.name}</b></> : null}
        {quotation.approvedAt ? ` on ${formatDate(quotation.approvedAt)}` : ""}. It is locked: nobody can
        edit or delete it.
      </Banner>
    );
  }
  if (!isOwner) {
    return (
      <Banner tone="info">
        This draft belongs to {quotation.createdBy.name}. Only they can edit or submit it.
      </Banner>
    );
  }
  return null;
}


const th = "bg-[#F4F6F3] px-3.5 py-3 text-left text-[13px] font-medium text-[#5F6B66]";
const td = "border-b border-[#EEF0EE] px-3.5 py-3.5 text-sm align-top";

function ItemsTable({ quotation }: { quotation: Quotation }) {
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
          {quotation.items.map((item) => (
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

function Totals({ quotation }: { quotation: Quotation }) {
  return (
    <div className="mt-4 flex justify-end">
      <dl className="w-80 max-w-full text-sm">
        <div className="flex justify-between py-1.5">
          <dt className="text-muted">Subtotal</dt>
          <dd>{baht(quotation.subtotal)}</dd>
        </div>
        <div className="flex justify-between py-1.5">
          <dt className="text-muted">VAT {formatQty(quotation.vatRate)}%</dt>
          <dd>{baht(quotation.vatAmount)}</dd>
        </div>
        <div className="mt-1.5 flex justify-between border-t border-[#EEF0EE] pt-3 text-lg font-semibold text-forest-900">
          <dt>Total</dt>
          <dd>{baht(quotation.total)}</dd>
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
