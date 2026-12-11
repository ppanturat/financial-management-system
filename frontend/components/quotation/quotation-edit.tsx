"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth-provider";
import { ErrorBanner } from "@/components/doc/error-banner";
import { Banner } from "@/components/doc/ui";
import { QuotationForm } from "@/components/quotation/quotation-form";
import { quotationActions } from "@/lib/quotation-actions";
import { getQuotation } from "@/lib/quotation-api";
import { useLoad } from "@/lib/use-load";

/** Loads the quotation and only shows the form to someone who may edit it. */
export function QuotationEdit({ id }: { id: string }) {
  const { user } = useAuth();
  const { data: quotation, error, reload } = useLoad((signal) => getQuotation(id, signal), id);

  if (!quotation) {
    return error ? <ErrorBanner error={error} onRetry={reload} /> : <p className="text-muted">Loading...</p>;
  }

  const can = quotationActions(quotation, user);
  if (!can.canEdit) {
    const reason = !can.isOwner
      ? `Only ${quotation.createdBy.name} can edit this quotation.`
      : `A ${quotation.status.toLowerCase()} quotation is locked.`;
    return (
      <Banner tone="info">
        {reason}{" "}
        <Link href={`/quotations/${id}`} className="font-semibold underline">
          Back to the quotation
        </Link>
      </Banner>
    );
  }

  return <QuotationForm quotation={quotation} />;
}
