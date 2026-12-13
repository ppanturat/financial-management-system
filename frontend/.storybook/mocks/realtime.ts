// Stand-in for lib/realtime.ts in Storybook (see main.ts): no Supabase connection, no events.
import type { User } from "@/lib/api";
import type { RealtimeChange } from "@/lib/realtime-api";

export type RealtimeListener = (change: RealtimeChange | null) => void;

export function subscribeRealtime(...args: [user: Pick<User, "id" | "role">, listener: RealtimeListener]): () => void {
  void args;
  return () => {};
}
