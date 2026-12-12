"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { ErrorBanner } from "@/components/doc/error-banner";
import { Banner } from "@/components/doc/ui";
import { ReceiptForm, receiptLimit } from "@/components/receipt/receipt-form";
import { invoiceActions } from "@/lib/invoice-actions";
import { getInvoice } from "@/lib/invoice-api";
import { getReceipt } from "@/lib/receipt-api";
import { useLoad } from "@/lib/use-load";

/** /receipts/new?invoiceId= : only for an approved invoice that still has room. */
export function ReceiptNew() {
  const invoiceId = useSearchParams().get("invoiceId");
  if (!invoiceId) {
    return (
      <Banner tone="info">
        A receipt starts from an approved invoice: open one and choose Record payment.{" "}
        <Link href="/invoices" className="font-semibold underline">
          Go to invoices
        </Link>
      </Banner>
    );
  }
  return <NewForInvoice invoiceId={invoiceId} />;
}

function NewForInvoice({ invoiceId }: { invoiceId: string }) {
  const { user } = useAuth();
  const { data: invoice, error, reload } = useLoad((signal) => getInvoice(invoiceId, signal), invoiceId);

  if (!invoice) {
    return error ? <ErrorBanner error={error} onRetry={reload} /> : <p className="text-muted">Loading...</p>;
  }

  const reason =
    invoice.status !== "APPROVED"
      ? `Only an approved invoice can get a receipt; ${invoice.number} is ${invoice.status.toLowerCase()}.`
      : receiptLimit(invoice) <= 0
        ? `Nothing is left to record on ${invoice.number}: its receipts already cover the total.`
        : null;
  if (reason) {
    return (
      <Banner tone="warn">
        {reason}{" "}
        <Link href={`/invoices/${invoiceId}`} className="font-semibold underline">
          Back to the invoice
        </Link>
      </Banner>
    );
  }

  return <ReceiptForm invoice={invoice} isOwner={invoiceActions(invoice, user).isOwner} />;
}

/** Loads the receipt and its invoice, and only shows the form to someone who may edit it. */
export function ReceiptEdit({ id }: { id: string }) {
  const { user } = useAuth();
  const { data, error, reload } = useLoad(async (signal) => {
    const receipt = await getReceipt(id, signal);
    const invoice = await getInvoice(receipt.invoiceId, signal);
    return { receipt, invoice };
  }, id);

  if (!data) {
    return error ? <ErrorBanner error={error} onRetry={reload} /> : <p className="text-muted">Loading...</p>;
  }

  const { receipt, invoice } = data;
  const can = invoiceActions(receipt, user);
  if (!can.canEdit) {
    return (
      <Banner tone="info">
        {can.isOwner
          ? `A ${receipt.status.toLowerCase()} receipt is locked.`
          : `Only ${receipt.createdBy.name} can edit this receipt.`}{" "}
        <Link href={`/receipts/${id}`} className="font-semibold underline">
          Back to the receipt
        </Link>
      </Banner>
    );
  }

  return <ReceiptForm invoice={invoice} receipt={receipt} isOwner />;
}
