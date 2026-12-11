"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth-provider";
import { ErrorBanner } from "@/components/doc/error-banner";
import { Banner } from "@/components/doc/ui";
import { InvoiceForm } from "@/components/invoice/invoice-form";
import { invoiceActions } from "@/lib/invoice-actions";
import { getInvoice } from "@/lib/invoice-api";
import { useLoad } from "@/lib/use-load";

/** Loads the invoice and only shows the form to someone who may edit it. */
export function InvoiceEdit({ id }: { id: string }) {
  const { user } = useAuth();
  const { data: invoice, error, reload } = useLoad((signal) => getInvoice(id, signal), id);

  if (!invoice) {
    return error ? <ErrorBanner error={error} onRetry={reload} /> : <p className="text-muted">Loading...</p>;
  }

  if (!invoiceActions(invoice, user).canEdit) {
    const reason = !invoiceActions(invoice, user).isOwner
      ? `Only ${invoice.createdBy.name} can edit this invoice.`
      : `A ${invoice.status.toLowerCase()} invoice is locked.`;
    return (
      <Banner tone="info">
        {reason}{" "}
        <Link href={`/invoices/${id}`} className="font-semibold underline">
          Back to the invoice
        </Link>
      </Banner>
    );
  }

  return <InvoiceForm invoice={invoice} />;
}
