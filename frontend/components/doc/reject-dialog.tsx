"use client";

import { X } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Dialog } from "@/components/doc/dialog";
import { ErrorBanner } from "@/components/doc/error-banner";
import { Button, Field, inputClass } from "@/components/doc/ui";

/** Reject needs a reason (CLAUDE.md, Business rules). `onReject` throws to keep the dialog open. */
export function RejectDialog({
  number,
  ownerName,
  onReject,
  onClose,
}: {
  number: string;
  ownerName: string;
  onReject: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const fieldId = useId();
  const [reason, setReason] = useState("");
  const [showMissing, setShowMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = reason.trim();
    if (!text) {
      setShowMissing(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onReject(text);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const missing = showMissing && reason.trim() === "";

  return (
    <Dialog title={`Reject ${number}?`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-[#3C4843]">
          {ownerName} will see your reason and can fix it and send it again.
        </p>
        <Field
          label="Reason"
          htmlFor={fieldId}
          required
          error={missing ? "Add a reason so the owner knows what to fix." : null}
        >
          <textarea
            id={fieldId}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Which line is wrong, and what should change"
            aria-invalid={missing}
            aria-describedby={missing ? `${fieldId}-error` : undefined}
            className={`${inputClass(missing)} py-3 leading-normal`}
          />
        </Field>
        {error ? <ErrorBanner error={error} /> : null}
        <div className="flex justify-end gap-2.5">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="reject" disabled={busy}>
            <X size={18} aria-hidden />
            {busy ? "Rejecting..." : "Reject"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
