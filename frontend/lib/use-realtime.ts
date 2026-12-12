"use client";

import { useEffect, useEffectEvent } from "react";
import { useAuth } from "@/components/auth-provider";
import { subscribeRealtime } from "@/lib/realtime";
import type { RealtimeChange, RealtimeDocType } from "@/lib/realtime-api";

/** Events closer together than this cause one reload. */
const DELAY_MS = 300;

/**
 * Calls `reload` when a document of one of `docTypes` changes on the server (D18),
 * and when the tab becomes visible again. Do not use it on an edit form:
 * a reload could replace what the user is typing.
 */
export function useRealtime(docTypes: RealtimeDocType[], reload: () => void) {
  const { user } = useAuth();
  const id = user?.id;
  const role = user?.role;
  const run = useEffectEvent(reload);
  const concernsUs = useEffectEvent(
    (change: RealtimeChange | null) => change === null || docTypes.includes(change.docType),
  );

  useEffect(() => {
    if (!id || !role) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reloadSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => run(), DELAY_MS);
    };
    const unsubscribe = subscribeRealtime({ id, role }, (change) => {
      if (concernsUs(change)) reloadSoon();
    });
    const onVisible = () => {
      if (document.visibilityState === "visible") reloadSoon();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      unsubscribe();
    };
  }, [id, role]);
}
