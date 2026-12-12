"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useRef } from "react";
import { ApiError } from "@/lib/api";
import { Banner, Button } from "@/components/doc/ui";

/** `retry`: which button helps. null = trying the same thing again cannot work. */
export type DescribedError = { title: string; text: string; retry: "reload" | "again" | null };

/** Exactly one full stop at the end. */
function sentence(text: string): string {
  const t = text.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/** Backend field names in plain words: "items.0.unitPrice must..." -> "Line 1 unit price must..." */
function readable(message: string): string {
  const words = message
    .replace(/items\.(\d+)\./, (_, i) => `line ${Number(i) + 1} `)
    .replace(/\b[a-z]+[A-Z][A-Za-z]*\b/g, (name) => name.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`));
  return sentence(words.charAt(0).toUpperCase() + words.slice(1));
}

/** Turns any error into "what happened, then what to do" (DESIGN.md, Words). */
export function describeError(err: unknown): DescribedError {
  // Status 0: the request never reached the server (refreshSession), same as a non-ApiError below.
  if (err instanceof ApiError && err.status !== 0) {
    switch (err.status) {
      case 400: {
        // Validation failures arrive as a list of messages.
        const list = Array.isArray(err.body?.message) ? err.body.message : [err.message];
        return { title: "Check the form.", text: list.map(readable).join(" "), retry: null };
      }
      case 403:
        return { title: "You can't do this.", text: sentence(err.message), retry: null };
      case 404:
        return /^(Quotation|Invoice|Receipt) not found/.test(err.message)
          ? {
              title: "We couldn't find this document.",
              text: "It may have been deleted. Go back to the list.",
              retry: null,
            }
          : { title: "That didn't work.", text: sentence(err.message), retry: null };
      case 409:
        return {
          title: "That can't be done right now.",
          text: `${sentence(err.message)} Reload to see the latest status.`,
          retry: "reload",
        };
      default:
        return err.status >= 500
          ? {
              title: "Something went wrong on the server.",
              text: "Try again in a moment. If it keeps happening, tell the team.",
              retry: "again",
            }
          : {
              title: "That didn't work.",
              text: sentence(err.message),
              retry: err.status === 429 ? "again" : null,
            };
    }
  }
  return {
    title: "Couldn't reach the server.",
    text: "Check your connection and try again. If you were saving, check whether it was saved before you save again.",
    retry: "again",
  };
}

export function ErrorBanner({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // A save or submit button can be far below the banner. "nearest" does nothing if it is already on screen.
  useEffect(() => {
    if (error) ref.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  if (!error) return null;
  const d = describeError(error);
  return (
    // The margins keep it clear of the phone tab bar when scrolled to.
    <div ref={ref} className="scroll-mt-4 scroll-mb-28">
      <Banner
        tone="error"
        action={
          onRetry && d.retry ? (
            <Button className="h-11" onClick={onRetry}>
              <RefreshCw size={16} aria-hidden />
              {d.retry === "reload" ? "Reload" : "Try again"}
            </Button>
          ) : undefined
        }
      >
        <b>{d.title}</b> {d.text}
      </Banner>
    </div>
  );
}
