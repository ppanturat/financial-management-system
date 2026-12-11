"use client";

import { RefreshCw } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Banner, Button } from "@/components/doc/ui";

export type DescribedError = { title: string; text: string; reload: boolean };

/** Turns any error into "what happened, then what to do" (DESIGN.md, Words). */
export function describeError(err: unknown): DescribedError {
  if (err instanceof ApiError) {
    switch (err.status) {
      case 400:
        return { title: "Check the form.", text: err.message, reload: false };
      case 403:
        return { title: "You can't do this.", text: err.message, reload: false };
      case 404:
        return {
          title: "We couldn't find this document.",
          text: "It may have been deleted. Go back to the list.",
          reload: false,
        };
      case 409:
        return {
          title: "That can't be done right now.",
          text: `${err.message}. Reload to see the latest status.`,
          reload: true,
        };
      default:
        return err.status >= 500
          ? {
              title: "Something went wrong on the server.",
              text: "Try again in a moment. If it keeps happening, tell the team.",
              reload: false,
            }
          : { title: "That didn't work.", text: err.message, reload: false };
    }
  }
  return {
    title: "Couldn't reach the server.",
    text: "Check your connection and try again. Nothing was saved.",
    reload: false,
  };
}

export function ErrorBanner({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return null;
  const d = describeError(error);
  return (
    <Banner
      tone="error"
      action={
        onRetry ? (
          <Button className="h-9" onClick={onRetry}>
            <RefreshCw size={16} aria-hidden />
            {d.reload ? "Reload" : "Try again"}
          </Button>
        ) : undefined
      }
    >
      <b>{d.title}</b> {d.text}
    </Banner>
  );
}
