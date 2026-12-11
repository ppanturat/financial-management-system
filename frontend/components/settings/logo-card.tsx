"use client";

import { Upload } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { ErrorBanner } from "@/components/doc/error-banner";
import { Banner, Button, Card, Field } from "@/components/doc/ui";
import { ApiError } from "@/lib/api";
import { uploadCompanyLogo } from "@/lib/settings-api";

const MAX_BYTES = 2 * 1024 * 1024; // same limit as the backend

/** Early check so a wrong file is caught before the upload. The server checks the real bytes. */
function checkFile(file: File): string | null {
  if (file.type !== "image/png" && file.type !== "image/jpeg") return "Choose a PNG or JPG image.";
  if (file.size > MAX_BYTES) return "That file is over 2 MB. Choose a smaller one.";
  return null;
}

/** What went wrong with the upload, in words an admin can act on. null = use the general error banner. */
function logoMessage(err: unknown): string | null {
  if (!(err instanceof ApiError)) return null;
  switch (err.status) {
    case 400:
      return err.message;
    case 413:
      return "The file is over 2 MB. Choose a smaller one.";
    case 502:
      return "File storage refused the upload. Try again in a moment.";
    case 503:
      return "Logo upload is not set up yet: the storage bucket or its keys are missing. Tell the team.";
    default:
      return null;
  }
}

function LogoBox({ src, caption }: { src: string; caption: string }) {
  return (
    <figure className="flex flex-col gap-1.5">
      <div className="flex h-28 w-56 items-center justify-center rounded-xl border border-[#DCE1DD] bg-white p-2">
        {/* A plain <img>: next/image would need the storage host added to the Next config. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="max-h-full max-w-full object-contain" />
      </div>
      <figcaption className="text-xs text-muted">{caption}</figcaption>
    </figure>
  );
}

export function LogoCard({
  logoUrl,
  onUploaded,
}: {
  logoUrl: string;
  onUploaded: (url: string) => void;
}) {
  const uid = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pick, setPick] = useState<{ file: File; url: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [uploaded, setUploaded] = useState(false);

  // Give the preview URL back to the browser when it is replaced or the card goes away.
  useEffect(() => {
    return () => {
      if (pick) URL.revokeObjectURL(pick.url);
    };
  }, [pick]);

  function clearChoice() {
    setPick(null);
    setProblem(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function onChoose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setError(null);
    setUploaded(false);
    if (!file) return clearChoice();
    const message = checkFile(file);
    if (message) {
      clearChoice();
      setProblem(message);
      return;
    }
    setProblem(null);
    setPick({ file, url: URL.createObjectURL(file) });
  }

  async function upload() {
    if (!pick) return;
    setBusy(true);
    setError(null);
    try {
      const { logoUrl: url } = await uploadCompanyLogo(pick.file);
      onUploaded(url);
      clearChoice();
      setUploaded(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const message = error ? logoMessage(error) : null;

  return (
    <Card title="Logo">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start gap-5">
          {logoUrl ? (
            <LogoBox src={logoUrl} caption="Current logo" />
          ) : (
            <p className="text-sm text-muted">No logo yet. Documents print without one.</p>
          )}
          {pick ? <LogoBox src={pick.url} caption="New logo, not uploaded yet" /> : null}
        </div>

        <Field
          label="Choose a file"
          htmlFor={`${uid}-file`}
          error={problem}
          hint="PNG or JPG, up to 2 MB. You see a preview first, and nothing changes until you press Upload."
        >
          <input
            ref={inputRef}
            id={`${uid}-file`}
            type="file"
            accept="image/png,image/jpeg"
            disabled={busy}
            onChange={onChoose}
            aria-invalid={!!problem}
            aria-describedby={problem ? `${uid}-file-error` : undefined}
            className="text-sm file:mr-3 file:h-11 file:cursor-pointer file:rounded-xl file:border file:border-line file:bg-card file:px-[18px] file:text-sm file:font-medium file:text-text hover:file:bg-surface"
          />
        </Field>

        {message ? (
          <Banner tone="error">
            <b>The logo was not uploaded.</b> {message}
          </Banner>
        ) : (
          <ErrorBanner error={error} />
        )}

        {pick ? (
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" disabled={busy} onClick={() => void upload()}>
              <Upload size={16} aria-hidden />
              {busy ? "Uploading..." : "Upload logo"}
            </Button>
            <Button disabled={busy} onClick={clearChoice}>
              Cancel
            </Button>
          </div>
        ) : null}

        <p role="status" className={uploaded ? "text-sm text-[#1D6B33]" : "sr-only"}>
          {uploaded ? "Logo uploaded. Documents use it from now on." : ""}
        </p>
      </div>
    </Card>
  );
}
