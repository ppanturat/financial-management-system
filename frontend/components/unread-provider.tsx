"use client";

import { usePathname } from "next/navigation";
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
 * - on navigation,
 * - after mark read / mark all read (`fms:notifications-changed` from lib/notification-api.ts).
 * A failed count keeps the last value: the badge is a hint, never an error.
 */
export function UnreadProvider({ children }: { children: ReactNode }) {
  const [unread, setUnread] = useState<number | null>(null);
  const pathname = usePathname();
  const latest = useRef(0);

  const refresh = useCallback(() => {
    const call = ++latest.current;
    countNotifications(true).then(
      (n) => {
        if (call === latest.current) setUnread(n);
      },
      () => {},
    );
  }, []);

  useRealtime(["QUOTATION", "INVOICE", "RECEIPT"], refresh);

  useEffect(() => {
    refresh();
  }, [pathname, refresh]);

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
