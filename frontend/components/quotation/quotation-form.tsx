"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { ErrorBanner } from "@/components/doc/error-banner";
import { focusFirstError } from "@/components/doc/focus-error";
import { baht } from "@/components/doc/format";
import { ItemsEditor, newItem, type ItemDraft, type ItemErrors } from "@/components/doc/items-editor";
import { Banner, Button, Card, Field, inputClass, tapArea } from "@/components/doc/ui";
import { PageTitle } from "@/components/page-title";
import { StatusBadge } from "@/components/status-badge";
import { estimateTotals } from "@/lib/invoice-estimate";
import {
  createQuotation,
  submitQuotation,
  updateQuotation,
  type Quotation,
  type QuotationInput,
} from "@/lib/quotation-api";
import { toCents } from "@/lib/money";

type FormState = {
  customerName: string;
  customerTaxId: string;
  customerAddress: string;
  customerContact: string;
  issueDate: string;
  validUntil: string;
  vatRate: string;
  notes: string;
  items: ItemDraft[];
};

type FieldName = "customerName" | "issueDate" | "validUntil" | "vatRate";

type Errors = { fields: Partial<Record<FieldName, string>>; items: ItemErrors; itemsMessage?: string };

function todayBangkok(): string {
  // en-CA formats as YYYY-MM-DD, which is what <input type="date"> and the API use.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function initialState(quotation?: Quotation): FormState {
  if (quotation) {
    return {
      customerName: quotation.customerName,
      customerTaxId: quotation.customerTaxId ?? "",
      customerAddress: quotation.customerAddress ?? "",
      customerContact: quotation.customerContact ?? "",
      issueDate: quotation.issueDate,
      validUntil: quotation.validUntil,
      vatRate: quotation.vatRate,
      notes: quotation.notes ?? "",
      items: quotation.items.map((it) =>
        newItem({ description: it.description, quantity: it.quantity, unitPrice: it.unitPrice }),
      ),
    };
  }
  const today = todayBangkok();
  return {
    customerName: "",
    customerTaxId: "",
    customerAddress: "",
    customerContact: "",
    issueDate: today,
    validUntil: addDays(today, 30),
    vatRate: "7.00",
    notes: "",
    items: [newItem()],
  };
}

const MAX_RATE_CENTS = 10000; // 100.00 %

/** Quick checks so the user sees problems before the round trip. The server checks again. */
function validate(f: FormState): Errors {
  const fields: Errors["fields"] = {};
  const items: ItemErrors = {};
  if (!f.customerName.trim()) fields.customerName = "Enter the customer name.";
  if (!f.validUntil) fields.validUntil = "Choose how long the quotation is valid.";
  else if (f.issueDate && f.validUntil < f.issueDate) fields.validUntil = "The valid-until date can't be before the issue date.";
  const rate = toCents(f.vatRate);
  if (rate === null || rate > MAX_RATE_CENTS) fields.vatRate = "Enter a rate from 0 to 100 with at most 2 decimals.";

  for (const it of f.items) {
    const e: ItemErrors[string] = {};
    if (!it.description.trim()) e.description = "Describe this line.";
    const q = toCents(it.quantity);
    if (q === null || q <= 0) e.quantity = "More than 0, up to 2 decimals.";
    if (toCents(it.unitPrice) === null) e.unitPrice = "0 or more, up to 2 decimals.";
    if (Object.keys(e).length > 0) items[it.key] = e;
  }
  const itemsMessage = f.items.length === 0 ? "Add at least one line." : undefined;
  return { fields, items, itemsMessage };
}

function hasErrors(e: Errors): boolean {
  return Object.keys(e.fields).length > 0 || Object.keys(e.items).length > 0 || !!e.itemsMessage;
}

const blankToNull = (s: string): string | null => (s.trim() === "" ? null : s.trim());

function toInput(f: FormState): QuotationInput {
  return {
    customerName: f.customerName.trim(),
    customerAddress: blankToNull(f.customerAddress),
    customerContact: blankToNull(f.customerContact),
    customerTaxId: blankToNull(f.customerTaxId),
    ...(f.issueDate ? { issueDate: f.issueDate } : {}),
    validUntil: f.validUntil,
    vatRate: f.vatRate.trim(),
    notes: blankToNull(f.notes),
    items: f.items.map((it) => ({
      description: it.description.trim(),
      quantity: it.quantity.trim(),
      unitPrice: it.unitPrice.trim(),
    })),
  };
}

/** Create (no `quotation`) or edit (`quotation` = the DRAFT or REJECTED one being changed). */
export function QuotationForm({ quotation }: { quotation?: Quotation }) {
  const router = useRouter();
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;
  const [form, setForm] = useState<FormState>(() => initialState(quotation));
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // After the first successful save, later saves update this quotation instead of creating another.
  const [savedId, setSavedId] = useState<string | null>(quotation?.id ?? null);
  const [submitFailed, setSubmitFailed] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const errors = attempted ? validate(form) : null;
  const estimate = estimateTotals(form.items, form.vatRate);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save(thenSubmit: boolean) {
    setAttempted(true);
    if (hasErrors(validate(form))) {
      focusFirstError(formRef.current);
      return;
    }
    setBusy(true);
    setError(null);
    setSubmitFailed(false);
    try {
      const input = toInput(form);
      const saved = savedId ? await updateQuotation(savedId, input) : await createQuotation(input);
      setSavedId(saved.id);
      if (thenSubmit) {
        try {
          await submitQuotation(saved.id);
        } catch (err) {
          setSubmitFailed(true);
          setError(err);
          return;
        }
      }
      router.push(`/quotations/${saved.id}`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const fe = errors?.fields ?? {};
  const backHref = savedId ? `/quotations/${savedId}` : "/quotations";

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
          <Link href="/quotations" className={`font-medium text-lavender-text hover:underline ${tapArea}`}>
            Quotations
          </Link>{" "}
          <span aria-hidden>/</span> {quotation ? quotation.number : "New quotation"}
        </nav>
        <PageTitle>{quotation ? `Edit ${quotation.number}` : "New quotation"}</PageTitle>
        <p className="text-sm text-muted">
          Prices exclude VAT. Totals are worked out again by the server when you save.
        </p>
      </header>

      {quotation?.status === "REJECTED" ? (
        <Banner tone="error">
          <b>Rejected.</b> Reason: {quotation.rejectReason ?? "none given"}. Fix it, then submit again.
        </Banner>
      ) : null}
      {errors && hasErrors(errors) ? (
        <Banner tone="error">
          <b>Check the form.</b> Fix the highlighted fields, then save again.
        </Banner>
      ) : null}
      {submitFailed ? (
        <Banner tone="warn">
          Your changes were saved, but the quotation was not submitted.{" "}
          <Link href={`/quotations/${savedId}`} className="font-semibold underline">
            Open it
          </Link>
          .
        </Banner>
      ) : null}
      <ErrorBanner error={error} />

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_34rem] flex-col gap-5">
          <Card title="Customer">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-4">
              <Field label="Customer name" htmlFor={id("name")} required error={fe.customerName}>
                <input
                  id={id("name")}
                  value={form.customerName}
                  onChange={(e) => set("customerName", e.target.value)}
                  aria-invalid={!!fe.customerName}
                  aria-describedby={fe.customerName ? `${id("name")}-error` : undefined}
                  className={`${inputClass(!!fe.customerName)} h-11`}
                />
              </Field>
              <Field label="Tax ID" htmlFor={id("tax")}>
                <input
                  id={id("tax")}
                  value={form.customerTaxId}
                  onChange={(e) => set("customerTaxId", e.target.value)}
                  className={`${inputClass()} h-11`}
                />
              </Field>
              <Field label="Address" htmlFor={id("addr")}>
                <textarea
                  id={id("addr")}
                  rows={2}
                  value={form.customerAddress}
                  onChange={(e) => set("customerAddress", e.target.value)}
                  className={`${inputClass()} py-3 leading-normal`}
                />
              </Field>
              <Field label="Contact" htmlFor={id("contact")}>
                <input
                  id={id("contact")}
                  value={form.customerContact}
                  onChange={(e) => set("customerContact", e.target.value)}
                  className={`${inputClass()} h-11`}
                />
              </Field>
            </div>
          </Card>

          <Card title="Dates and VAT">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-4">
              <Field label="Issue date" htmlFor={id("issue")} error={fe.issueDate}>
                <input
                  id={id("issue")}
                  type="date"
                  value={form.issueDate}
                  onChange={(e) => set("issueDate", e.target.value)}
                  aria-invalid={!!fe.issueDate}
                  aria-describedby={fe.issueDate ? `${id("issue")}-error` : undefined}
                  className={`${inputClass(!!fe.issueDate)} h-11`}
                />
              </Field>
              <Field label="Valid until" htmlFor={id("valid")} required error={fe.validUntil}>
                <input
                  id={id("valid")}
                  type="date"
                  min={form.issueDate || undefined}
                  value={form.validUntil}
                  onChange={(e) => set("validUntil", e.target.value)}
                  aria-invalid={!!fe.validUntil}
                  aria-describedby={fe.validUntil ? `${id("valid")}-error` : undefined}
                  className={`${inputClass(!!fe.validUntil)} h-11`}
                />
              </Field>
              <Field label="VAT rate (%)" htmlFor={id("vat")} required error={fe.vatRate}>
                <input
                  id={id("vat")}
                  inputMode="decimal"
                  value={form.vatRate}
                  onChange={(e) => set("vatRate", e.target.value)}
                  aria-invalid={!!fe.vatRate}
                  aria-describedby={fe.vatRate ? `${id("vat")}-error` : undefined}
                  className={`${inputClass(!!fe.vatRate)} h-11`}
                />
              </Field>
            </div>
          </Card>

          <Card title="Items">
            {errors?.itemsMessage ? <p className="mb-2 text-sm text-danger">{errors.itemsMessage}</p> : null}
            <ItemsEditor
              items={form.items}
              lineTotals={estimate.lines}
              errors={errors?.items ?? {}}
              disabled={busy}
              onChange={(items) => set("items", items)}
            />
          </Card>

          <Card>
            <Field label="Notes for the customer" htmlFor={id("notes")}>
              <textarea
                id={id("notes")}
                rows={3}
                value={form.notes}
                onChange={(e) => set("notes", e.target.value)}
                className={`${inputClass()} py-3 leading-normal`}
              />
            </Field>
          </Card>
        </div>

        <aside className="flex min-w-0 flex-[1_1_18rem] flex-col gap-4 lg:sticky lg:top-6">
          <Card>
            <div className="mb-3.5 flex items-center justify-between">
              <h2 className="text-base font-semibold">Summary</h2>
              <StatusBadge status={quotation?.status ?? "DRAFT"} />
            </div>
            <dl className="text-sm">
              <div className="flex justify-between py-1.5">
                <dt className="text-muted">Subtotal</dt>
                <dd>{baht(estimate.subtotal)}</dd>
              </div>
              <div className="flex justify-between py-1.5">
                <dt className="text-muted">VAT {form.vatRate.trim() || "0"}%</dt>
                <dd>{baht(estimate.vatAmount)}</dd>
              </div>
              <div className="mt-1.5 flex justify-between border-t border-[#EEF0EE] pt-3 text-lg font-semibold text-forest-900">
                <dt>Total</dt>
                <dd>{baht(estimate.total)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-muted">Estimated. The server recalculates when you save.</p>
            <div className="mt-4 flex flex-col gap-2.5">
              <Button type="submit" disabled={busy}>
                {busy ? "Saving..." : quotation ? "Save changes" : "Save draft"}
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => void save(true)}>
                Submit for approval
              </Button>
              <Link
                href={backHref}
                className="flex h-11 items-center justify-center text-sm font-medium text-lavender-text hover:underline"
              >
                Cancel
              </Link>
            </div>
            <p className="mt-3 text-xs text-muted">
              Submitting sends it to an admin and locks editing until they decide.
            </p>
          </Card>
        </aside>
      </div>
    </form>
  );
}
