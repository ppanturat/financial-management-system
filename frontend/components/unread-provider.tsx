"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/components/auth-provider";
import { countNotifications, NOTIFICATIONS_CHANGED } from "@/lib/notification-api";
import { useRealtime } from "@/lib/use-realtime";

type Unread = {
  /** Unread notifications of the logged-in user; null until the first answer. */
  unread: number | null;
  refresh: () => void;
};

const UnreadContext = createContext<Unread>({ unread: null, refresh: () => {} });

/**
 * One shared unread count for the header bell and the dashboard (docs/api.md,
 * Notifications: `total` of `?unread=true&pageSize=1`). It refetches:
 * - on a realtime change (every notification comes from a submit, approve or reject, D18),
 * - when the window gets focus or the tab becomes visible,
 * - after mark read / mark all read (`fms:notifications-changed` from lib/notification-api.ts).
 * It only asks once AuthProvider says "authenticated", so no request goes out before the
 * session is restored. Calls go through api(), which refreshes the token once on a 401.
 * A failed count keeps the last value: the badge is a hint, never an error.
 */
export function UnreadProvider({ children }: { children: ReactNode }) {
  const [unread, setUnread] = useState<number | null>(null);
  const { status } = useAuth();
  const ready = status === "authenticated";
  const latest = useRef(0);

  const refresh = useCallback(() => {
    if (!ready) return;
    const call = ++latest.current;
    countNotifications(true).then(
      (n) => {
        if (call === latest.current) setUnread(n);
      },
      () => {},
    );
  }, [ready]);

  useRealtime(["QUOTATION", "INVOICE", "RECEIPT"], refresh);

  // First count once the session is ready (refresh changes when `ready` does).
  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    window.addEventListener("focus", refresh);
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
    };
  }, [refresh]);

  const value = useMemo(() => ({ unread, refresh }), [unread, refresh]);
  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}

export function useUnread(): Unread {
  return useContext(UnreadContext);
}

/** "Notifications, 3 unread" / "Notifications". */
export function unreadLabel(unread: number | null): string {
  return unread ? `Notifications, ${unread} unread` : "Notifications";
}

/** Badge text: 1-9, then "9+". */
export function badgeText(unread: number): string {
  return unread > 9 ? "9+" : String(unread);
}
