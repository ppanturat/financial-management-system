"use client";

import { CircleCheck, ExternalLink, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { ErrorBanner } from "@/components/doc/error-banner";
import { Banner, Button, Card } from "@/components/doc/ui";
import {
  createLinkCode,
  getCurrentUser,
  unlinkLine,
  type LinkCode,
} from "@/lib/line-api";

const CHECK_EVERY_MS = 3000;

function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    timeZone: "Asia/Bangkok", // D16: the same clock as the rest of the app
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** "LINE notifications" on the user's own profile (D13). */
export function LineCard() {
  const { user, updateUser } = useAuth();
  const [link, setLink] = useState<LinkCode | null>(null);
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const linked = !!user?.lineLinked;

  // While a code is shown, check every 3 s whether LINE linked it. Stops when the
  // user is linked, the code expires, or the page is left (cleanup).
  useEffect(() => {
    if (!link || linked) return;
    const controller = new AbortController();
    const expiresAt = new Date(link.expiresAt).getTime();
    const timer = setInterval(() => {
      if (Date.now() >= expiresAt) {
        clearInterval(timer);
        setExpired(true);
        return;
      }
      if (document.hidden) return;
      getCurrentUser(controller.signal)
        .then((me) => {
          if (me.lineLinked) {
            clearInterval(timer);
            setLink(null);
            updateUser(me);
          }
        })
        .catch(() => {
          // A failed check is retried on the next tick.
        });
    }, CHECK_EVERY_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [link, linked, updateUser]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const start = () =>
    run(async () => {
      setLink(await createLinkCode());
      setExpired(false);
    });

  const unlink = () =>
    run(async () => {
      await unlinkLine();
      if (user) updateUser({ ...user, lineLinked: false });
    });

  return (
    <Card title="LINE notifications">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Get a LINE message when a document is submitted, approved or rejected.
        </p>
        <ErrorBanner error={error} />

        {linked ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#E1F4E3] px-3 py-1 text-[13px] font-semibold text-[#1D6B33]">
              <CircleCheck size={16} aria-hidden />
              Linked
            </span>
            <Button onClick={unlink} disabled={busy}>
              Unlink
            </Button>
          </div>
        ) : link && !expired ? (
          <div className="flex flex-col gap-4 rounded-2xl bg-lime-50 p-5">
            <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm font-medium text-forest-900">
              <li>
                {link.addFriendUrl ? (
                  <a
                    href={link.addFriendUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-lavender-text underline"
                  >
                    Add our LINE account as a friend
                    <ExternalLink size={14} aria-hidden />
                  </a>
                ) : (
                  "Add our LINE account as a friend"
                )}
                , if you haven&apos;t yet.
              </li>
              <li>Send it this code in a LINE chat.</li>
            </ol>
            <p
              className="font-mono text-4xl font-semibold tracking-[0.3em] text-forest-900 select-all"
              aria-label={`Code ${link.code.split("").join(" ")}`}
            >
              {link.code}
            </p>
            <p className="text-xs text-muted">
              Valid until {timeOf(link.expiresAt)}. This page updates by itself
              once LINE replies &quot;Linked&quot;.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {expired ? (
              <Banner tone="warn">
                <b>The code expired.</b> Get a new code and send it within 10
                minutes.
              </Banner>
            ) : null}
            <div>
              <Button variant="primary" onClick={start} disabled={busy}>
                <MessageCircle size={18} aria-hidden />
                {expired ? "Get a new code" : "Link LINE"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
