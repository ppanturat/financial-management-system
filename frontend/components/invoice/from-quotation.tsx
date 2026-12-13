"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ErrorBanner } from "@/components/doc/error-banner";
import { baht } from "@/components/doc/format";
import { ItemsView } from "@/components/doc/items-view";
import { Banner, Button, Card, Field, LinkButton, inputClass, tapArea } from "@/components/doc/ui";
import { PageTitle } from "@/components/page-title";
import { createInvoiceFromQuotation, getQuotation } from "@/lib/from-quotation-api";
import { estimateTotals } from "@/lib/invoice-estimate";
import { toCents } from "@/lib/money";
import { maxPercent, shareOfSubtotal } from "@/lib/percent-share";
import { useLoad } from "@/lib/use-load";

const ONE_HUNDRED_PERCENT = 10000; // in cents of a percent

/** Step 2 of "invoice from quotation" (D22): how much of the quotation to invoice. */
export function FromQuotation({ quotationId }: { quotationId: string }) {
  const router = useRouter();
  const percentId = useId();
  const { data: q, error, reload } = useLoad((signal) => getQuotation(quotationId, signal), quotationId);
  // null = not typed yet: the field then starts at what is left of the quotation.
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState<unknown>(null);

  const crumbs = (
    <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
      <Link href="/invoices" className={`font-medium text-lavender-text hover:underline ${tapArea}`}>
        Invoices
      </Link>{" "}
      <span aria-hidden>/</span>{" "}
      <Link href="/invoices/from-quotation" className={`font-medium text-lavender-text hover:underline ${tapArea}`}>
        From quotation
      </Link>
    </nav>
  );

  if (!q) {
    return (
      <div className="flex flex-col gap-4">
        {crumbs}
        {error ? <ErrorBanner error={error} onRetry={reload} /> : <p className="text-muted">Loading...</p>}
      </div>
    );
  }

  if (q.status !== "APPROVED") {
    return (
      <div className="flex flex-col gap-4">
        {crumbs}
        <Banner tone="warn">
          Only an approved quotation can be invoiced; {q.number} is {q.status.toLowerCase()}.
        </Banner>
      </div>
    );
  }

  const remaining = q.remainingSubtotal;
  const limit = remaining !== undefined ? maxPercent(q.subtotal, remaining) : null;
  const limitCents = limit !== null ? toCents(limit) : null;
  // A limit of 0.00 also means nothing: the remainder is under 0.01% of the subtotal.
  const nothingLeft = limitCents === 0;
  const percent = typed ?? (limit !== null && limit !== "100.00" ? limit : "100");
  const cents = toCents(percent);
  const invalid = cents === null || cents <= 0 || cents > ONE_HUNDRED_PERCENT;
  const overLimit = limitCents !== null && cents !== null && cents > limitCents;

  let message: string | null = null;
  if (invalid) message = "Enter a percent above 0 and up to 100, with at most 2 decimals.";
  else if (overLimit) message = `Only ${limit}% of this quotation is left to invoice.`;

  let blocked: string | null = message;
  if (nothingLeft) {
    blocked =
      toCents(remaining ?? "0") === 0
        ? "Nothing is left to invoice. Drafts count too: edit or delete a draft invoice to free some up."
        : `Only ${baht(remaining)} is left, less than 0.01% of the quotation. Create a normal invoice for it instead.`;
  }

  // Nothing to create: show what the quotation holds and a way back, not a dead form.
  if (nothingLeft) {
    return (
      <div className="flex flex-col gap-5">
        <header className="flex flex-col gap-1">
          {crumbs}
          <PageTitle>Invoice from {q.number}</PageTitle>
          <p className="text-sm text-muted">{q.customerName}</p>
        </header>
        <Banner tone="warn">{blocked}</Banner>
        {q.items ? (
          <Card title="Quotation lines">
            <ItemsView items={q.items} />
          </Card>
        ) : null}
        <LinkButton href={`/quotations/${quotationId}`} className="self-start">
          Back to quotation
        </LinkButton>
      </div>
    );
  }

  // A preview of the new invoice. The server calculates the real amounts.
  let preview: { subtotal: string; vat: string; total: string } | null = null;
  if (!invalid && !nothingLeft) {
    if (cents === ONE_HUNDRED_PERCENT) {
      preview = { subtotal: q.subtotal, vat: q.vatAmount, total: q.total };
    } else {
      const share = shareOfSubtotal(q.subtotal, percent);
      if (share !== null) {
        const est = estimateTotals([{ quantity: "1", unitPrice: share }], q.vatRate);
        preview = { subtotal: est.subtotal, vat: est.vatAmount, total: est.total };
      }
    }
  }

  async function create() {
    if (invalid || overLimit || nothingLeft) return;
    setBusy(true);
    setCreateError(null);
    try {
      const whole = cents === ONE_HUNDRED_PERCENT;
      const invoice = await createInvoiceFromQuotation(quotationId, whole ? undefined : percent.trim());
      router.push(`/invoices/${invoice.id}/edit`);
    } catch (err) {
      setCreateError(err);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        {crumbs}
        <PageTitle>Invoice from {q.number}</PageTitle>
        <p className="text-sm text-muted">{q.customerName}</p>
      </header>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_30rem] flex-col gap-5">
          {nothingLeft ? null : (
            <Card title="How much do you want to invoice?">
              <div className="flex max-w-xs flex-col gap-3">
                <Field
                  label="Share of the quotation (%)"
                  htmlFor={percentId}
                  required
                  error={message}
                  hint="100 copies every line. Less makes one line with that share of the subtotal."
                >
                  <input
                    id={percentId}
                    inputMode="decimal"
                    value={percent}
                    onChange={(e) => setTyped(e.target.value)}
                    aria-invalid={!!message}
                    aria-describedby={message ? `${percentId}-error` : undefined}
                    className={`${inputClass(!!message)} h-11`}
                  />
                </Field>
                {limit !== null && limit !== "100.00" && percent !== limit ? (
                  <Button variant="accent" className="self-start" onClick={() => setTyped(limit)}>
                    Use the whole remainder ({limit}%)
                  </Button>
                ) : null}
              </div>
            </Card>
          )}

          {remaining !== undefined && q.invoicedSubtotal !== undefined ? (
            <Banner tone={nothingLeft ? "warn" : "info"}>
              Already invoiced {baht(q.invoicedSubtotal)} of {baht(q.subtotal)} (before VAT). Left to
              invoice: <b>{baht(remaining)}</b>.
            </Banner>
          ) : (
            <Banner tone="info">
              The server checks that all invoices from this quotation stay within its subtotal. If
              this one would go over, it tells you how much is left.
            </Banner>
          )}
          <ErrorBanner error={createError} />
        </div>

        <aside className="flex min-w-0 flex-[1_1_18rem] flex-col gap-4 lg:sticky lg:top-6">
          <Card title="New invoice">
            <dl className="text-sm">
              <div className="flex justify-between py-1.5">
                <dt className="text-muted">Quotation subtotal</dt>
                <dd>{baht(q.subtotal)}</dd>
              </div>
              <div className="flex justify-between py-1.5">
                <dt className="text-muted">Invoice subtotal</dt>
                <dd>{preview ? baht(preview.subtotal) : "-"}</dd>
              </div>
              <div className="flex justify-between py-1.5">
                <dt className="text-muted">VAT {q.vatRate}%</dt>
                <dd>{preview ? baht(preview.vat) : "-"}</dd>
              </div>
              <div className="mt-1.5 flex justify-between border-t border-[#EEF0EE] pt-3 text-lg font-semibold text-forest-900">
                <dt>Total</dt>
                <dd>{preview ? baht(preview.total) : "-"}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-muted">Estimated. The server calculates the real amounts.</p>
            <Button
              variant="primary"
              className="mt-4 w-full"
              disabled={busy || invalid || overLimit || nothingLeft}
              onClick={() => void create()}
            >
              {busy ? "Creating..." : "Create draft invoice"}
            </Button>
            {blocked ? <p className="mt-2 text-xs text-danger">{blocked}</p> : null}
            <p className="mt-3 text-xs text-muted">
              It opens as a draft you can change before you submit. The quotation stays as it was.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}
