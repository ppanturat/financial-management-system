"use client";

import { Check } from "lucide-react";
import { useId, useRef, useState, type ChangeEvent } from "react";
import { ErrorBanner } from "@/components/doc/error-banner";
import { focusFirstError } from "@/components/doc/focus-error";
import { Banner, Button, Card, Field, inputClass } from "@/components/doc/ui";
import {
  updateCompanySettings,
  type CompanySettingsFull,
  type CompanySettingsPatch,
} from "@/lib/settings-api";

type FieldKey = Exclude<keyof CompanySettingsPatch, "templateConfig">;
type FormState = Record<FieldKey, string>;

type FieldDef = {
  key: FieldKey;
  label: string;
  /** Same limit as the backend DTO (update-company-settings.dto.ts). */
  max: number;
  multiline?: boolean;
  email?: boolean;
  hint?: string;
};

const SECTIONS: { title: string; fields: FieldDef[] }[] = [
  {
    title: "Company",
    fields: [
      { key: "companyName", label: "Company name", max: 200 },
      { key: "taxId", label: "Tax ID", max: 50 },
      { key: "address", label: "Address", max: 500, multiline: true },
      { key: "phone", label: "Phone", max: 50 },
      { key: "email", label: "Email", max: 254, email: true },
    ],
  },
  {
    title: "Printed text",
    fields: [
      {
        key: "headerText",
        label: "Header text",
        max: 500,
        multiline: true,
        hint: "Optional. A small line under the company details.",
      },
      {
        key: "footerText",
        label: "Footer text",
        max: 500,
        multiline: true,
        hint: "Optional. Bottom left of every page. Empty shows the document number.",
      },
    ],
  },
  {
    title: "Bank details",
    fields: [
      { key: "bankName", label: "Bank name", max: 100 },
      { key: "bankAccountName", label: "Account name", max: 200 },
      { key: "bankAccountNo", label: "Account number", max: 50 },
      { key: "swiftCode", label: "SWIFT code", max: 20 },
      {
        key: "financeEmail",
        label: "Finance email",
        max: 254,
        email: true,
        hint: "Invoices ask customers to send proof of payment here.",
      },
    ],
  },
];

const FIELDS = SECTIONS.flatMap((s) => s.fields);
/** These two columns are nullable: an empty box clears them. The others are "" when empty. */
const NULLABLE: ReadonlySet<FieldKey> = new Set(["headerText", "footerText"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toForm(settings: CompanySettingsFull): FormState {
  const form = {} as FormState;
  for (const { key } of FIELDS) form[key] = settings[key] ?? "";
  return form;
}

/** Only the fields that differ from the last saved settings, so another admin's edits are not overwritten. */
function toPatch(form: FormState, saved: CompanySettingsFull): CompanySettingsPatch {
  const patch: Record<string, string | null> = {};
  for (const { key } of FIELDS) {
    const now = form[key].trim();
    if (now === (saved[key] ?? "").trim()) continue;
    patch[key] = NULLABLE.has(key) && now === "" ? null : now;
  }
  return patch as CompanySettingsPatch;
}

/** Quick check before the round trip. The server checks again. */
function validate(form: FormState): Partial<Record<FieldKey, string>> {
  const errors: Partial<Record<FieldKey, string>> = {};
  for (const f of FIELDS) {
    const value = form[f.key].trim();
    if (f.email && value !== "" && !EMAIL_PATTERN.test(value)) {
      errors[f.key] = "Enter a valid email address, or leave it empty.";
    }
  }
  return errors;
}

export function CompanyForm({ initial }: { initial: CompanySettingsFull }) {
  const uid = useId();
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState<FormState>(() => toForm(initial));
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [justSaved, setJustSaved] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const errors = attempted ? validate(form) : {};
  const hasErrors = Object.keys(errors).length > 0;
  const dirty = Object.keys(toPatch(form, saved)).length > 0;

  function set(key: FieldKey, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setJustSaved(false);
  }

  async function save() {
    setAttempted(true);
    if (Object.keys(validate(form)).length > 0) {
      focusFirstError(formRef.current);
      return;
    }
    const patch = toPatch(form, saved);
    if (Object.keys(patch).length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const next = await updateCompanySettings(patch);
      setSaved(next);
      setForm(toForm(next));
      setAttempted(false);
      setJustSaved(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="flex flex-col gap-5"
    >
      {attempted && hasErrors ? (
        <Banner tone="error">
          <b>Check the form.</b> Fix the highlighted fields, then save again.
        </Banner>
      ) : null}
      <ErrorBanner error={error} />

      {SECTIONS.map((section) => (
        <Card key={section.title} title={section.title}>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-4">
            {section.fields.map((f) => {
              const fid = `${uid}-${f.key}`;
              const err = errors[f.key];
              const shared = {
                id: fid,
                value: form[f.key],
                maxLength: f.max,
                disabled: busy,
                autoComplete: "off",
                "aria-invalid": !!err,
                "aria-describedby": err ? `${fid}-error` : undefined,
                onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                  set(f.key, e.target.value),
              };
              return (
                <Field key={f.key} label={f.label} htmlFor={fid} error={err} hint={f.hint}>
                  {f.multiline ? (
                    <textarea rows={2} {...shared} className={`${inputClass(!!err)} py-3 leading-normal`} />
                  ) : (
                    <input type={f.email ? "email" : "text"} {...shared} className={`${inputClass(!!err)} h-11`} />
                  )}
                </Field>
              );
            })}
          </div>
        </Card>
      ))}

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="primary" disabled={busy || !dirty}>
          {busy ? "Saving..." : "Save changes"}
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
    </form>
  );
}
