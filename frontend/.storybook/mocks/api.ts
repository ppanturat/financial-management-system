// A fake backend for Storybook. preview.tsx swaps window.fetch for every story, so the real
// lib/api.ts runs unchanged but no request ever leaves the browser. Stories add routes with
// `parameters.api`; anything under /api with no route answers 404 and logs a warning.
import type { User } from "@/lib/api";
import type { AppNotification } from "@/lib/notification-api";
import { adminUser, paged } from "./data";

export type HttpReply = { status: number; body?: unknown };
export type MockReply = HttpReply | typeof LOADING | typeof OFFLINE;
export type MockRequest = { method: string; url: URL; body: unknown };
export type MockRoute = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** A string matches the path exactly (query ignored); a RegExp is tested on path + query. */
  path: string | RegExp;
  reply: MockReply | ((req: MockRequest) => MockReply);
};

/** A reply that never arrives, to show a loading state. */
export const LOADING = "loading" as const;

/** The request never reaches the server (fetch throws), like being offline. */
export const OFFLINE = "offline" as const;

export const ok = (body?: unknown): HttpReply => (body === undefined ? { status: 204 } : { status: 200, body });

/** An error the way NestJS sends it. */
export const fail = (status: number, message: string | string[] = "Request failed"): HttpReply => ({
  status,
  body: { statusCode: status, message, error: "Error" },
});

/** Shortcuts for a GET route. */
export const get = (path: string | RegExp, reply: MockRoute["reply"]): MockRoute => ({ method: "GET", path, reply });

export type MockApiParameters = {
  /** Logged-in user; null = logged out. Default: the admin. */
  user?: User | null;
  /** Unread notifications for the bell. Default 0. */
  unread?: number;
  api?: MockRoute[];
};

function matches(route: MockRoute, req: MockRequest): boolean {
  if (route.method && route.method !== req.method) return false;
  return typeof route.path === "string"
    ? route.path === req.url.pathname
    : route.path.test(req.url.pathname + req.url.search);
}

function defaults({ user, unread = 0 }: MockApiParameters): MockRoute[] {
  return [
    {
      method: "POST",
      path: "/auth/refresh",
      reply: user ? ok({ accessToken: "storybook", user }) : fail(401, "Unauthorized"),
    },
    { method: "POST", path: "/auth/logout", reply: ok() },
    { method: "GET", path: "/auth/me", reply: user ? ok(user) : fail(401, "Unauthorized") },
    { method: "GET", path: "/realtime/token", reply: fail(503, "Realtime is off in Storybook") },
    // The bell count (unread-provider.tsx). Goes before the story routes so a notifications list
    // route does not answer it.
    { method: "GET", path: /^\/notifications\?page=1&pageSize=1&unread=true$/, reply: ok(paged([], unread, 1)) },
  ];
}

function readBody(init?: RequestInit): unknown {
  if (typeof init?.body !== "string") return init?.body ?? undefined;
  try {
    return JSON.parse(init.body);
  } catch {
    return init.body;
  }
}

export function createMockFetch(params: MockApiParameters, realFetch: typeof fetch): typeof fetch {
  const base = defaults({ user: params.user === undefined ? adminUser : params.user, unread: params.unread });
  const [refresh, logout, me, realtime, bell] = base;
  const routes = [bell, ...(params.api ?? []), refresh, logout, me, realtime];

  return async (input, init) => {
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const full = new URL(href, window.location.href);
    if (!full.pathname.startsWith("/api/")) return realFetch(input, init);

    const url = new URL(full.pathname.slice("/api".length) + full.search, full.origin);
    const req: MockRequest = { method: (init?.method ?? "GET").toUpperCase(), url, body: readBody(init) };
    const route = routes.find((r) => matches(r, req));
    if (!route) {
      console.warn(`[storybook api] no mock for ${req.method} ${url.pathname}${url.search}`);
      return json(fail(404, "No mock for this request"));
    }
    const reply = typeof route.reply === "function" ? route.reply(req) : route.reply;
    if (reply === LOADING) {
      // Never settles, except when the screen aborts it (unmount or a new key).
      return new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))),
      );
    }
    await new Promise((r) => setTimeout(r, 150)); // feels like a network
    if (reply === OFFLINE) throw new TypeError("Failed to fetch");
    return json(reply);
  };
}

function json(reply: HttpReply): Response {
  if (reply.status === 204 || reply.body === undefined) return new Response(null, { status: reply.status });
  return new Response(JSON.stringify(reply.body), {
    status: reply.status,
    headers: { "Content-Type": "application/json" },
  });
}

/** GET list route: `/quotation`, with any query. Answers one page with `rows`, or `reply` if given. */
export function list(path: string, rows: unknown[] | MockReply): MockRoute {
  const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return {
    method: "GET",
    path: new RegExp(`^${escaped}(\\?.*)?$`),
    reply: Array.isArray(rows) ? ok(paged(rows)) : rows,
  };
}

/** GET /notifications that honours `unread`, `page` and `pageSize`, plus the mark-read routes. */
export function notificationRoutes(rows: AppNotification[]): MockRoute[] {
  return [
    {
      method: "GET",
      path: /^\/notifications(\?.*)?$/,
      reply: ({ url }) => {
        const unread = url.searchParams.get("unread") === "true";
        const page = Number(url.searchParams.get("page") ?? 1);
        const size = Number(url.searchParams.get("pageSize") ?? 20);
        const all = unread ? rows.filter((n) => !n.readAt) : rows;
        return ok({ data: all.slice((page - 1) * size, page * size), total: all.length, page, pageSize: size });
      },
    },
    {
      method: "PUT",
      path: /^\/notifications\/[^/]+\/read$/,
      reply: ({ url }) => {
        const n = rows.find((r) => url.pathname.includes(r.id));
        return n ? ok({ ...n, readAt: new Date().toISOString() }) : fail(404, "Notification not found");
      },
    },
    { method: "PUT", path: "/notifications/read-all", reply: ok({ updated: rows.filter((n) => !n.readAt).length }) },
  ];
}

type Doc = { id: string; number: string; status: string; customerName: string; invoiceId?: string };

/**
 * A small fake of one document API (/quotation, /invoice or /receipt): the list (status, search,
 * invoiceId, page), one document, and create, edit, submit, approve, reject and delete. Changes are
 * not kept: each answer is built from `rows`.
 */
export function documentRoutes(path: "/quotation" | "/invoice" | "/receipt", rows: Doc[]): MockRoute[] {
  const name = { "/quotation": "Quotation", "/invoice": "Invoice", "/receipt": "Receipt" }[path];
  const find = (url: URL) => rows.find((r) => url.pathname.split("/")[2] === r.id);
  const one = (change: (doc: Doc, body: unknown) => Doc) => ({ url, body }: MockRequest) => {
    const doc = find(url);
    return doc ? ok(change(doc, body)) : fail(404, `${name} not found`);
  };
  const id = "([^/?]+)";
  return [
    {
      method: "GET",
      path: new RegExp(`^${path}(\\?.*)?$`),
      reply: ({ url }) => {
        const q = url.searchParams;
        const page = Number(q.get("page") ?? 1);
        const size = Number(q.get("pageSize") ?? 20);
        const search = (q.get("search") ?? "").toLowerCase();
        const found = rows.filter(
          (r) =>
            (!q.get("status") || r.status === q.get("status")) &&
            (!q.get("invoiceId") || r.invoiceId === q.get("invoiceId")) &&
            (!search || `${r.number} ${r.customerName}`.toLowerCase().includes(search)),
        );
        return ok({ data: found.slice((page - 1) * size, page * size), total: found.length, page, pageSize: size });
      },
    },
    { method: "GET", path: new RegExp(`^${path}/${id}$`), reply: one((d) => d) },
    { method: "POST", path, reply: ({ body }) => ok({ ...rows[0], status: "DRAFT", ...(body as object) }) },
    { method: "PUT", path: new RegExp(`^${path}/${id}$`), reply: one((d, body) => ({ ...d, ...(body as object) })) },
    { method: "PUT", path: new RegExp(`^${path}/${id}/submit$`), reply: one((d) => ({ ...d, status: "SUBMITTED" })) },
    { method: "PUT", path: new RegExp(`^${path}/${id}/approve$`), reply: one((d) => ({ ...d, status: "APPROVED" })) },
    {
      method: "PUT",
      path: new RegExp(`^${path}/${id}/reject$`),
      reply: one((d, body) => ({ ...d, status: "REJECTED", rejectReason: (body as { reason?: string })?.reason ?? null })),
    },
    { method: "DELETE", path: new RegExp(`^${path}/${id}$`), reply: one(() => ({}) as Doc) },
  ];
}
