// The one realtime connection of the tab (D18). Screens do not use this file
// directly: they call useRealtime() from "@/lib/use-realtime".
import { RealtimeClient } from "@supabase/realtime-js";
import type { User } from "@/lib/api";
import { getRealtimeToken, type RealtimeChange, type RealtimeToken } from "@/lib/realtime-api";

// Public values, put into the browser code at build time. Never the secret key.
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** D18. The backend must send with the same setting, or nothing arrives. */
const PRIVATE_CHANNELS = true;
/** A new token is fetched this long before the old one expires. */
const RENEW_BEFORE_MS = 5 * 60_000;
/** Stays open this long with no screen listening, so changing page does not reconnect. */
const IDLE_MS = 5_000;

/** `null` means: events may have been missed, so refetch anyway. */
export type RealtimeListener = (change: RealtimeChange | null) => void;

type Connection = { key: string; client: RealtimeClient };

const listeners = new Set<RealtimeListener>();
let connection: Connection | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Adds a listener, and connects if this is the first one.
 * Returns the function that removes it. Does nothing if Supabase is not configured.
 */
export function subscribeRealtime(
  user: Pick<User, "id" | "role">,
  listener: RealtimeListener,
): () => void {
  if (!SUPABASE_URL || !PUBLISHABLE_KEY) return () => {};
  clearTimeout(idleTimer);
  const key = `${user.id}:${user.role}`;
  // Another user logged in on this tab: never reuse the old connection.
  if (connection && connection.key !== key) disconnect();
  listeners.add(listener);
  if (!connection) void connect(key, user, SUPABASE_URL, PUBLISHABLE_KEY);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) idleTimer = setTimeout(disconnect, IDLE_MS);
  };
}

/** Joins user:<id>, and admins for an admin. */
async function connect(
  key: string,
  user: Pick<User, "id" | "role">,
  url: string,
  apikey: string,
) {
  let current: RealtimeToken | null = null;

  /** The library asks on every heartbeat (25 s): reuse the token until it is nearly expired. */
  async function freshToken(): Promise<string> {
    if (!current || Date.parse(current.expiresAt) - Date.now() < RENEW_BEFORE_MS) {
      current = await getRealtimeToken();
    }
    return current.token;
  }

  const endpoint = `${url.replace(/\/+$/, "").replace(/^http/, "ws")}/realtime/v1`;
  const client = new RealtimeClient(endpoint, { params: { apikey }, accessToken: freshToken });
  const mine: Connection = { key, client };
  connection = mine;

  // Get the token before joining. A failure is not thrown here, it leaves `current` empty.
  await client.setAuth();
  if (connection !== mine) return; // Closed while we were waiting.
  if (!current) {
    console.warn("Realtime is off: no token from /realtime/token");
    connection = null; // The next screen that opens tries again.
    return;
  }

  const topics = user.role === "ADMIN" ? [`user:${user.id}`, "admins"] : [`user:${user.id}`];
  for (const topic of topics) {
    client
      .channel(topic, { config: { private: PRIVATE_CHANNELS } })
      .on("broadcast", { event: "changed" }, ({ payload }) => emit(payload as RealtimeChange))
      .subscribe((status, error) => {
        // Also runs after every reconnect. Broadcasts are not replayed, so refetch.
        if (status === "SUBSCRIBED") {
          console.info(`Realtime subscribed: ${topic}`);
          emit(null);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn(`Realtime ${status}: ${topic}`, error?.message ?? "");
        }
      });
  }
}

function emit(change: RealtimeChange | null) {
  listeners.forEach((listener) => listener(change));
}

function disconnect() {
  clearTimeout(idleTimer);
  const old = connection;
  connection = null;
  void old?.client.removeAllChannels();
}
