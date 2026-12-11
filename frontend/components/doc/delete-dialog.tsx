"use client";

import { Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Dialog } from "@/components/doc/dialog";
import { ErrorBanner } from "@/components/doc/error-banner";
import { Button } from "@/components/doc/ui";

/** Delete is always confirmed (DESIGN.md, Buttons). `onConfirm` throws to keep the dialog open. */
export function DeleteDialog({
  title,
  children,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="text-sm leading-normal text-[#3C4843]">{children}</div>
      {error ? <ErrorBanner error={error} /> : null}
      <div className="flex justify-end gap-2.5">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="delete" onClick={() => void confirm()} disabled={busy}>
          <Trash2 size={18} aria-hidden />
          {busy ? "Deleting..." : "Delete"}
        </Button>
      </div>
    </Dialog>
  );
}
