"use client";

import dynamic from "next/dynamic";
import { Check, RotateCcw } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { ErrorBanner } from "@/components/doc/error-banner";
import { Banner, Button, Card, Field, inputClass } from "@/components/doc/ui";
import type { PdfKind } from "@/components/pdf/pdf-source";
import {
  DEFAULT_TEMPLATE_CONFIG,
  MAX_TERMS_LENGTH,
  MAX_TITLE_LENGTH,
  contrastWithWhite,
  isHexColor,
  hasUnsupportedText,
  isReadableAccent,
  type TemplateConfig,
} from "@/components/pdf/template-config";
import { ApiError } from "@/lib/api";
import { getCompanySettings, updateCompanySettings, type CompanySettingsFull } from "@/lib/settings-api";
import { useLoad } from "@/lib/use-load";

const TemplatePreview = dynamic(() => import("./template-preview"), {
  ssr: false,
  loading: () => <p className="text-muted">Loading preview...</p>,
});

const KINDS: { kind: PdfKind; label: string }[] = [
  { kind: "quotation", label: "Quotation" },
  { kind: "invoice", label: "Invoice" },
  { kind: "receipt", label: "Receipt" },
];

const TOGGLES: { key: "showLogo" | "showBankDetails" | "showNotes" | "showSignatures"; label: string; hint: string }[] =
  [
    { key: "showLogo", label: "Company logo", hint: "In the header of every document." },
    { key: "showBankDetails", label: "Bank details", hint: "The payment block on invoices." },
    { key: "showNotes", label: "Notes", hint: "The Notes block on quotations and invoices." },
    { key: "showSignatures", label: "Signature lines", hint: "Prepared by, Approved by and the receipt signature." },
  ];

/** What the editor sends: the fields that differ from the saved config. */
function diff(form: TemplateConfig, saved: TemplateConfig) {
  const patch: Record<string, unknown> = {};
  if (form.accentColor.toUpperCase() !== saved.accentColor) patch.accentColor = form.accentColor.toUpperCase();
  const titles: Record<string, string> = {};
  for (const k of ["quotation", "invoice", "receipt"] as const) {
    if (form.titles[k].trim() !== saved.titles[k]) titles[k] = form.titles[k].trim();
  }
  if (Object.keys(titles).length > 0) patch.titles = titles;
  for (const { key } of TOGGLES) if (form[key] !== saved[key]) patch[key] = form[key];
  const terms = (form.terms ?? "").trim() || null;
  if (terms !== saved.terms) patch.terms = terms;
  return patch;
}

const NOT_PRINTABLE =
  "Use English letters, numbers and common symbols. Thai, other scripts and emoji print as empty boxes in the PDFs.";

function validate(form: TemplateConfig): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!isHexColor(form.accentColor)) errors.accentColor = "Enter a colour like #12352B.";
  else if (!isReadableAccent(form.accentColor)) {
    errors.accentColor = `Too light: white text on it has a contrast of ${contrastWithWhite(form.accentColor).toFixed(1)}:1, and 4.5:1 is needed. Pick a darker colour.`;
  }
  for (const k of ["quotation", "invoice", "receipt"] as const) {
    if (form.titles[k].trim() === "") errors[`title-${k}`] = "A title is required.";
    else if (hasUnsupportedText(form.titles[k])) errors[`title-${k}`] = NOT_PRINTABLE;
  }
  if (form.terms && hasUnsupportedText(form.terms)) errors.terms = NOT_PRINTABLE;
  return errors;
}

export function TemplateEditorScreen() {
  const { data, error, reload } = useLoad((signal) => getCompanySettings(signal), "company-settings-template");
  if (!data) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <Banner tone="error">
          <b>Company settings are not set up.</b> The settings row is missing in the database. Tell the team.
        </Banner>
      );
    }
    return error ? <ErrorBanner error={error} onRetry={reload} /> : <p className="text-muted">Loading...</p>;
  }
  return <Editor initial={data} />;
}

function Editor({ initial }: { initial: CompanySettingsFull }) {
  const uid = useId();
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState<TemplateConfig>(initial.templateConfig);
  const [kind, setKind] = useState<PdfKind>("quotation");
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [justSaved, setJustSaved] = useState(false);

  // The preview rebuilds a PDF on every change, so it follows the form a moment after typing stops.
  const [previewConfig, setPreviewConfig] = useState(form);
  useEffect(() => {
    const id = setTimeout(() => setPreviewConfig(form), 400);
    return () => clearTimeout(id);
  }, [form]);

  const errors = validate(form);
  const patch = diff(form, saved.templateConfig);
  const dirty = Object.keys(patch).length > 0;
  const isDefault = JSON.stringify(form) === JSON.stringify(DEFAULT_TEMPLATE_CONFIG);

  function change(next: Partial<TemplateConfig>) {
    setForm((f) => ({ ...f, ...next }));
    setJustSaved(false);
  }

  async function save() {
    setAttempted(true);
    if (Object.keys(errors).length > 0 || !dirty) return;
    setBusy(true);
    setError(null);
    try {
      const next = await updateCompanySettings({ templateConfig: patch });
      setSaved(next);
      setForm(next.templateConfig);
      setAttempted(false);
      setJustSaved(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  // Only valid colours reach the preview, so a half-typed colour never breaks it.
  const previewable = {
    ...previewConfig,
    accentColor: isReadableAccent(previewConfig.accentColor)
      ? previewConfig.accentColor
      : saved.templateConfig.accentColor,
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex flex-col gap-5"
      >
        <p className="text-sm text-muted">
          Changes the look of every quotation, invoice and receipt that is not approved yet. Approved documents keep the
          template they were approved with. The DRAFT watermark always stays on unapproved documents.
        </p>
        {attempted && Object.keys(errors).length > 0 ? (
          <Banner tone="error">
            <b>Check the form.</b> Fix the highlighted fields, then save again.
          </Banner>
        ) : null}
        <ErrorBanner error={error} />

        <Card title="Colour">
          <Field
            label="Accent colour"
            htmlFor={`${uid}-accent`}
            error={errors.accentColor}
            hint="Used for the title, table header and totals. Must be dark enough for white text."
          >
            <div className="flex items-center gap-3">
              <input
                type="color"
                aria-label="Pick a colour"
                value={isHexColor(form.accentColor) ? form.accentColor : DEFAULT_TEMPLATE_CONFIG.accentColor}
                disabled={busy}
                onChange={(e) => change({ accentColor: e.target.value.toUpperCase() })}
                className="h-11 w-14 cursor-pointer rounded-xl border border-line bg-card p-1"
              />
              <input
                id={`${uid}-accent`}
                type="text"
                value={form.accentColor}
                maxLength={7}
                disabled={busy}
                autoComplete="off"
                aria-invalid={!!errors.accentColor}
                onChange={(e) => change({ accentColor: e.target.value })}
                className={`${inputClass(!!errors.accentColor)} h-11 w-32 font-mono`}
              />
            </div>
          </Field>
        </Card>

        <Card title="Titles">
          <div className="flex flex-col gap-4">
            {KINDS.map(({ kind: k, label }) => (
              <Field key={k} label={`${label} title`} htmlFor={`${uid}-title-${k}`} error={errors[`title-${k}`]}>
                <input
                  id={`${uid}-title-${k}`}
                  type="text"
                  value={form.titles[k]}
                  maxLength={MAX_TITLE_LENGTH}
                  disabled={busy}
                  autoComplete="off"
                  aria-invalid={!!errors[`title-${k}`]}
                  onChange={(e) => change({ titles: { ...form.titles, [k]: e.target.value } })}
                  className={`${inputClass(!!errors[`title-${k}`])} h-11`}
                />
              </Field>
            ))}
          </div>
        </Card>

        <Card title="Sections">
          <ul className="flex flex-col gap-3">
            {TOGGLES.map(({ key, label, hint }) => (
              <li key={key}>
                <label className="flex min-h-11 cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={form[key]}
                    disabled={busy}
                    onChange={(e) => change({ [key]: e.target.checked })}
                    className="mt-1 size-5 accent-forest-900"
                  />
                  <span>
                    <span className="block text-[15px] font-medium text-text">{label}</span>
                    <span className="block text-sm text-muted">{hint}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Terms">
          <Field
            label="Terms (optional)"
            htmlFor={`${uid}-terms`}
            error={errors.terms}
            hint={`Printed as a "Terms" block on every document. Up to ${MAX_TERMS_LENGTH} characters. Leave empty for none.`}
          >
            <textarea
              id={`${uid}-terms`}
              rows={4}
              value={form.terms ?? ""}
              maxLength={MAX_TERMS_LENGTH}
              disabled={busy}
              onChange={(e) => change({ terms: e.target.value })}
              aria-invalid={!!errors.terms}
              className={`${inputClass(!!errors.terms)} py-3 leading-normal`}
            />
          </Field>
        </Card>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary" disabled={busy || !dirty}>
            {busy ? "Saving..." : "Save template"}
          </Button>
          <Button
            disabled={busy || isDefault}
            onClick={() => {
              setForm(DEFAULT_TEMPLATE_CONFIG);
              setJustSaved(false);
            }}
          >
            <RotateCcw size={16} aria-hidden />
            Reset to defaults
          </Button>
          <p role="status" className="flex items-center gap-1.5 text-sm text-[#1D6B33]">
            {justSaved ? (
              <>
                <Check size={16} aria-hidden />
                Saved.
              </>
            ) : null}
          </p>
        </div>
        {isDefault && !dirty ? null : (
          <p className="text-sm text-muted">Reset only fills the form. Press Save to apply it.</p>
        )}
      </form>

      <div className="flex flex-col gap-3">
        <div role="tablist" aria-label="Preview" className="flex gap-2">
          {KINDS.map(({ kind: k, label }) => (
            <button
              key={k}
              role="tab"
              type="button"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={`h-11 rounded-xl border px-4 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-lavender-500 ${
                kind === k
                  ? "border-forest-900 bg-forest-900 text-white"
                  : "border-line bg-card text-text hover:bg-surface"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <TemplatePreview kind={kind} company={saved} config={previewable} />
        <p className="text-sm text-muted">Preview with sample data. Your company details come from Company settings.</p>
      </div>
    </div>
  );
}
