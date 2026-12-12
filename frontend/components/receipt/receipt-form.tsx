"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { ErrorBanner } from "@/components/doc/error-banner";
import { focusFirstError } from "@/components/doc/focus-error";
import { baht, todayBangkok } from "@/components/doc/format";
import { Banner, Button, Card, Field, inputClass, tapArea } from "@/components/doc/ui";
import { PageTitle } from "@/components/page-title";
import { StatusBadge } from "@/components/status-badge";
import type { Invoice } from "@/lib/invoice-api";
import { centsToString, toCents } from "@/lib/money";
import {
  createReceipt,
  PAYMENT_METHODS,
  submitReceipt,
  updateReceipt,
  type PaymentMethod,
  type Receipt,
  type ReceiptInput,
} from "@/lib/receipt-api";

type FormState = {
  amount: string;
  paymentDate: string;
  receiptDate: string;
  paymentMethod: PaymentMethod;
  transactionRef: string;
  receivedBy: string;
};

function initialState(invoice: Invoice, receipt?: Receipt): FormState {
  if (receipt) {
    return {
      amount: receipt.amount,
      paymentDate: receipt.paymentDate,
      receiptDate: receipt.receiptDate,
      paymentMethod: receipt.paymentMethod,
      transactionRef: receipt.transactionRef ?? "",
      receivedBy: receipt.receivedBy ?? "",
    };
  }
  const today = todayBangkok();
  return {
    amount: invoice.remainingAmount,
    paymentDate: today,
    receiptDate: today,
    paymentMethod: "BANK_TRANSFER",
    transactionRef: "",
    receivedBy: "",
  };
}

/**
 * The most this receipt may be, in cents. remainingAmount already subtracts every receipt that
 * is not REJECTED, so the one being edited gets its own amount back.
 */
export function receiptLimit(invoice: Invoice, receipt?: Receipt): number {
  const remaining = toCents(invoice.remainingAmount) ?? 0;
  const own = receipt && receipt.status !== "REJECTED" ? (toCents(receipt.amount) ?? 0) : 0;
  return remaining + own;
}

function amountError(amount: string, limit: number): string | null {
  const cents = toCents(amount);
  if (cents === null || cents <= 0) return "Enter an amount above 0, like 10700.00 (no commas).";
  if (cents > limit) return `That's more than the ${baht(centsToString(limit))} you can still record on this invoice.`;
  return null;
}

function toInput(f: FormState): ReceiptInput {
  return {
    amount: f.amount.trim(),
    paymentDate: f.paymentDate,
    ...(f.receiptDate ? { receiptDate: f.receiptDate } : {}),
    paymentMethod: f.paymentMethod,
    transactionRef: f.transactionRef.trim() || null,
    receivedBy: f.receivedBy.trim() || null,
  };
}

/** Create (no `receipt`) or edit (`receipt` = the DRAFT or REJECTED one being changed). */
export function ReceiptForm({
  invoice,
  receipt,
  isOwner,
}: {
  invoice: Invoice;
  receipt?: Receipt;
  isOwner: boolean;
}) {
  const router = useRouter();
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;
  const [form, setForm] = useState<FormState>(() => initialState(invoice, receipt));
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // After the first successful save, later saves update this receipt instead of creating another.
  const [savedId, setSavedId] = useState<string | null>(receipt?.id ?? null);
  const [submitFailed, setSubmitFailed] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const limit = receiptLimit(invoice, receipt);
  const amountMessage = amountError(form.amount, limit);
  // Over the limit shows while typing; an empty or badly written amount waits for Save.
  const overLimit = (toCents(form.amount) ?? 0) > limit;
  const shownAmountError = attempted || overLimit ? amountMessage : null;
  const dateError = attempted && !form.paymentDate ? "Choose the payment date." : null;

  const total = toCents(invoice.total) ?? 0;
  const paid = toCents(invoice.paidAmount) ?? 0;
  const pending = Math.max(0, total - paid - (toCents(invoice.remainingAmount) ?? 0));

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save(thenSubmit: boolean) {
    setAttempted(true);
    if (amountMessage || !form.paymentDate) {
      focusFirstError(formRef.current);
      return;
    }
    setBusy(true);
    setError(null);
    setSubmitFailed(false);
    try {
      const input = toInput(form);
      const saved = savedId ? await updateReceipt(savedId, input) : await createReceipt(invoice.id, input);
      setSavedId(saved.id);
      if (thenSubmit) {
        try {
          await submitReceipt(saved.id);
        } catch (err) {
          setSubmitFailed(true);
          setError(err);
          return;
        }
      }
      router.push(`/receipts/${saved.id}`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const backHref = savedId ? `/receipts/${savedId}` : `/invoices/${invoice.id}`;

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save(false);
      }}
      className="flex flex-col gap-5"
    >
      <header className="flex flex-col gap-1">
        <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
          <Link href="/receipts" className={`font-medium text-lavender-text hover:underline ${tapArea}`}>
            Receipts
          </Link>{" "}
          <span aria-hidden>/</span> {receipt ? receipt.number : "New receipt"}
        </nav>
        <PageTitle>{receipt ? `Edit ${receipt.number}` : "New receipt"}</PageTitle>
        <p className="text-sm text-muted">Record a payment against an approved invoice.</p>
      </header>

      {!isOwner ? (
        <Banner tone="info">
          This receipt will belong to <b>{invoice.createdBy.name}</b>, the invoice owner. Only they can submit
          it, and they are not alerted about a draft, so tell them.
        </Banner>
      ) : null}
      {receipt?.status === "REJECTED" ? (
        <Banner tone="error">
          <b>Rejected.</b> Reason: {receipt.rejectReason ?? "none given"}. Fix it, then submit again.
        </Banner>
      ) : null}
      {submitFailed ? (
        <Banner tone="warn">
          Your changes were saved, but the receipt was not submitted.{" "}
          <Link href={`/receipts/${savedId}`} className="font-semibold underline">
            Open it
          </Link>
          .
        </Banner>
      ) : null}
      <ErrorBanner error={error} />

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_34rem] flex-col gap-5">
          <Card title="Payment">
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4">
                <Field label="Amount (THB)" htmlFor={id("amount")} required error={shownAmountError}>
                  <input
                    id={id("amount")}
                    inputMode="decimal"
                    value={form.amount}
                    onChange={(e) => set("amount", e.target.value)}
                    aria-invalid={!!shownAmountError}
                    aria-describedby={shownAmountError ? `${id("amount")}-error` : undefined}
                    className={`${inputClass(!!shownAmountError)} h-11`}
                  />
                </Field>
                <Field label="Payment date" htmlFor={id("paid")} required error={dateError}>
                  <input
                    id={id("paid")}
                    type="date"
                    value={form.paymentDate}
                    onChange={(e) => set("paymentDate", e.target.value)}
                    aria-invalid={!!dateError}
                    aria-describedby={dateError ? `${id("paid")}-error` : undefined}
                    className={`${inputClass(!!dateError)} h-11`}
                  />
                </Field>
                <Field label="Receipt date" htmlFor={id("issued")}>
                  <input
                    id={id("issued")}
                    type="date"
                    value={form.receiptDate}
                    onChange={(e) => set("receiptDate", e.target.value)}
                    className={`${inputClass()} h-11`}
                  />
                </Field>
              </div>
              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-[#3C4843]">Payment method</legend>
                <div className="flex flex-wrap gap-2.5">
                  {PAYMENT_METHODS.map((m) => (
                    <label
                      key={m.value}
                      className={`flex h-11 items-center gap-2 rounded-xl border px-4 text-sm ${
                        form.paymentMethod === m.value
                          ? "border-lavender-500 bg-lavender-50 font-semibold text-lavender-text"
                          : "border-[#DCE1DD] bg-card"
                      }`}
                    >
                      <input
                        type="radio"
                        name={id("method")}
                        checked={form.paymentMethod === m.value}
                        onChange={() => set("paymentMethod", m.value)}
                        className="accent-lavender-500"
                      />
                      {m.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4">
                <Field label="Transaction reference" htmlFor={id("ref")} hint="From the bank slip">
                  <input
                    id={id("ref")}
                    maxLength={100}
                    value={form.transactionRef}
                    onChange={(e) => set("transactionRef", e.target.value)}
                    className={`${inputClass()} h-11`}
                  />
                </Field>
                <Field label="Received by" htmlFor={id("by")} hint="Printed on the receipt">
                  <input
                    id={id("by")}
                    maxLength={200}
                    value={form.receivedBy}
                    onChange={(e) => set("receivedBy", e.target.value)}
                    className={`${inputClass()} h-11`}
                  />
                </Field>
              </div>
            </div>
          </Card>
        </div>

        <aside className="flex min-w-0 flex-[1_1_18rem] flex-col gap-4 lg:sticky lg:top-6">
          <Card title="Invoice">
            <Link href={`/invoices/${invoice.id}`} className={`font-semibold text-lavender-text hover:underline ${tapArea}`}>
              {invoice.number}
            </Link>
            <p className="text-sm">{invoice.customerName}</p>
            <p className="mb-2 text-xs text-muted">Customer copied from the invoice</p>
            <dl className="text-sm">
              <div className="flex justify-between gap-3 py-1.5">
                <dt className="text-muted">Invoice total</dt>
                <dd>{baht(invoice.total)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-1.5">
                <dt className="text-muted">Approved receipts</dt>
                <dd>{baht(invoice.paidAmount)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-1.5">
                <dt className="text-muted">On draft or submitted</dt>
                <dd>{baht(centsToString(pending))}</dd>
              </div>
              <div className="mt-1.5 flex justify-between gap-3 border-t border-[#EEF0EE] pt-3 text-base font-semibold text-lavender-text">
                <dt>This one can be up to</dt>
                <dd>{baht(centsToString(limit))}</dd>
              </div>
            </dl>
          </Card>
          <Card>
            <div className="mb-3.5 flex items-center justify-between">
              <h2 className="text-base font-semibold">Receipt</h2>
              <StatusBadge status={receipt?.status ?? "DRAFT"} />
            </div>
            <div className="flex flex-col gap-2.5">
              <Button type="submit" disabled={busy}>
                {busy ? "Saving..." : receipt ? "Save changes" : "Save draft"}
              </Button>
              {isOwner ? (
                <Button variant="primary" disabled={busy} onClick={() => void save(true)}>
                  Submit for approval
                </Button>
              ) : null}
              <Link
                href={backHref}
                className="flex h-11 items-center justify-center text-sm font-medium text-lavender-text hover:underline"
              >
                Cancel
              </Link>
            </div>
            {isOwner ? (
              <p className="mt-3 text-xs text-muted">
                Submitting sends it to an admin and locks editing until they decide.
              </p>
            ) : null}
          </Card>
        </aside>
      </div>
    </form>
  );
}
