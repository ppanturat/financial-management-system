// A fake backend for Storybook. preview.tsx swaps window.fetch once, so the real lib/api.ts runs
// unchanged but no request ever leaves the browser. Each request is answered from the story that is
// on screen right now (`current`), so changing a control changes the answers.
// - `parameters.api`: a list of routes, or a function of the story's args that returns them.
// - `args.role` (ADMIN / USER / LOGGED_OUT) or `parameters.user`: who is logged in.
// - `args.unread` or `parameters.unread`: the bell count, unless a story route answers it.
// Every request is logged in the Actions panel as "API". Anything under /api with no route
// answers 404 and logs a warning.
import { fn } from "storybook/test";
import type { User } from "@/lib/api";
import type { AppNotification } from "@/lib/notification-api";
import { adminUser, normalUser, paged } from "./data";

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

/** Shortcut for a GET route. */
export const get = (path: string | RegExp, reply: MockRoute["reply"]): MockRoute => ({ method: "GET", path, reply });

export type Role = "ADMIN" | "USER" | "LOGGED_OUT";

/** The user for a role control. */
export function userFor(role: Role, patch: Partial<User> = {}): User | null {
  if (role === "LOGGED_OUT") return null;
  return { ...(role === "ADMIN" ? adminUser : normalUser), ...patch };
}

export type MockApiParameters = {
  /** Logged-in user; null = logged out. Default: the admin. `args.role` wins. */
  user?: User | null;
  /** Unread notifications for the bell. Default 0. `args.unread` wins. */
  unread?: number;
  api?: MockRoute[] | ((args: Record<string, unknown>) => MockRoute[]);
};

/** The story on screen. preview.tsx sets it on every render, before any effect runs. */
export const current: { parameters: MockApiParameters; args: Record<string, unknown> } = { parameters: {}, args: {} };

/** Logs each request in the Actions panel. */
export const apiCall = fn().mockName("API");

function matches(route: MockRoute, req: MockRequest): boolean {
  if (route.method && route.method !== req.method) return false;
  return typeof route.path === "string"
    ? route.path === req.url.pathname
    : route.path.test(req.url.pathname + req.url.search);
}

function routesNow(): MockRoute[] {
  const { parameters, args } = current;
  const role = args.role as Role | undefined;
  const user =
    role !== undefined
      ? userFor(role, typeof args.userName === "string" ? { name: args.userName } : {})
      : parameters.user === undefined
        ? adminUser
        : parameters.user;
  const unread = typeof args.unread === "number" ? args.unread : (parameters.unread ?? 0);
  const story = typeof parameters.api === "function" ? parameters.api(args) : (parameters.api ?? []);
  return [
    ...story,
    { method: "POST", path: "/auth/refresh", reply: user ? ok({ accessToken: "storybook", user }) : fail(401, "Unauthorized") },
    { method: "POST", path: "/auth/logout", reply: ok() },
    { method: "GET", path: "/auth/me", reply: user ? ok(user) : fail(401, "Unauthorized") },
    { method: "GET", path: "/realtime/token", reply: fail(503, "Realtime is off in Storybook") },
    // The bell count (unread-provider.tsx), when no story route answers it.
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

/** Mock requests not answered yet (LOADING, or still in the network delay): how to end each. */
const pending = new Set<() => void>();

/**
 * Ends every unanswered request of the story before (they reject with AbortError). preview.tsx
 * calls it when the story or its args change. Needed because lib/api.ts shares one session refresh
 * between callers and sends it with no abort signal: left pending, the next story would wait on the
 * old story's refresh, forever for LOADING or with the old story's user, and stay on "Loading...".
 */
export function abortMockRequests(): void {
  for (const abort of [...pending]) abort();
}

export function createMockFetch(realFetch: typeof fetch): typeof fetch {
  return async (input, init) => {
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const full = new URL(href, window.location.href);
    if (!full.pathname.startsWith("/api/")) return realFetch(input, init);

    const url = new URL(full.pathname.slice("/api".length) + full.search, full.origin);
    const req: MockRequest = { method: (init?.method ?? "GET").toUpperCase(), url, body: readBody(init) };
    apiCall(`${req.method} ${url.pathname}${url.search}`, ...(req.body === undefined ? [] : [req.body]));
    const route = routesNow().find((r) => matches(r, req));
    if (!route) {
      console.warn(`[storybook api] no mock for ${req.method} ${url.pathname}${url.search}`);
      return json(fail(404, "No mock for this request"));
    }
    const reply = typeof route.reply === "function" ? route.reply(req) : route.reply;
    // LOADING never settles, except when the screen aborts it (unmount or a new key) or the story
    // changes. Anything else waits 150 ms, which feels like a network.
    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        pending.delete(abort);
        reject(new DOMException("Aborted", "AbortError"));
      };
      const timer =
        reply === LOADING
          ? undefined
          : setTimeout(() => {
              pending.delete(abort);
              resolve();
            }, 150);
      pending.add(abort);
      init?.signal?.addEventListener("abort", abort);
    });
    if (reply === OFFLINE) throw new TypeError("Failed to fetch");
    return json(reply as HttpReply); // LOADING never gets here
  };
}

function json(reply: HttpReply): Response {
  if (reply.status === 204 || reply.body === undefined) return new Response(null, { status: reply.status });
  return new Response(JSON.stringify(reply.body), {
    status: reply.status,
    headers: { "Content-Type": "application/json" },
  });
}

// ---------- Controls -> replies ----------

/** The "state" control of a screen. */
export type LoadState = "data" | "empty" | "loading" | "error" | "offline" | "not found";

export const stateArg = (options: LoadState[] = ["data", "empty", "loading", "error", "offline"]) => ({
  control: "inline-radio" as const,
  options,
  description: "What the mock API answers for the screen's main request.",
});

export const roleArg = {
  control: "inline-radio" as const,
  options: ["ADMIN", "USER", "LOGGED_OUT"],
  description: "Who is logged in (the mock /auth/refresh).",
};

/** The reply for a load state: `data` for "data", `empty` for "empty". */
export function replyFor(state: LoadState, data: unknown, empty: unknown = data, notFound = "Not found"): MockReply {
  switch (state) {
    case "data":
      return ok(data);
    case "empty":
      return ok(empty);
    case "loading":
      return LOADING;
    case "error":
      return fail(500, "Internal server error");
    case "offline":
      return OFFLINE;
    case "not found":
      return fail(404, notFound);
  }
}

/** The "what happens when you save" control. */
export type Outcome = "succeeds" | "fails (400)" | "fails (409)" | "fails (500)" | "never answers";

export const outcomeArg = {
  control: "select" as const,
  options: ["succeeds", "fails (400)", "fails (409)", "fails (500)", "never answers"],
  description: "What the mock API answers when the action is sent.",
};

export function outcomeReply(outcome: Outcome, success: (req: MockRequest) => MockReply): MockRoute["reply"] {
  return (req) => {
    switch (outcome) {
      case "succeeds":
        return success(req);
      case "fails (400)":
        return fail(400, ["customerName should not be empty"]);
      case "fails (409)":
        return fail(409, "The document changed on the server");
      case "fails (500)":
        return fail(500, "Internal server error");
      case "never answers":
        return LOADING;
    }
  };
}

// ---------- Route helpers ----------

/** GET list route: `/quotation`, with any query. Answers one page of `rows` (or `reply`). */
export function list(path: string, rows: unknown[] | MockReply): MockRoute {
  const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return {
    method: "GET",
    path: new RegExp(`^${escaped}(\\?.*)?$`),
    reply: Array.isArray(rows) ? pageOf(rows) : rows,
  };
}

/** Answers `page` and `pageSize` of the query from `rows`. */
function pageOf(rows: unknown[]): (req: MockRequest) => MockReply {
  return ({ url }) => {
    const page = Number(url.searchParams.get("page") ?? 1);
    const size = Number(url.searchParams.get("pageSize") ?? 20);
    return ok({ data: rows.slice((page - 1) * size, page * size), total: rows.length, page, pageSize: size });
  };
}

/**
 * GET /notifications that honours `unread`, `page` and `pageSize` (so it also answers the bell),
 * plus mark read and mark all read.
 */
export function notificationRoutes(rows: AppNotification[], state: LoadState = "data"): MockRoute[] {
  return [
    {
      method: "GET",
      path: /^\/notifications(\?.*)?$/,
      reply: (req) => {
        const isBell = req.url.searchParams.get("pageSize") === "1";
        if (state !== "data" && state !== "empty" && !isBell) return replyFor(state, null);
        const source = state === "empty" ? [] : rows;
        const unread = req.url.searchParams.get("unread") === "true";
        return pageOf(unread ? source.filter((n) => !n.readAt) : source)(req);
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
 * not kept: each answer is built from `rows`. `outcome` decides what the changes answer.
 */
export function documentRoutes(
  path: "/quotation" | "/invoice" | "/receipt",
  rows: Doc[],
  outcome: Outcome = "succeeds",
): MockRoute[] {
  const name = { "/quotation": "Quotation", "/invoice": "Invoice", "/receipt": "Receipt" }[path];
  const find = (url: URL) => rows.find((r) => url.pathname.split("/")[2] === r.id);
  const one = (change: (doc: Doc, body: unknown) => Doc) => ({ url, body }: MockRequest) => {
    const doc = find(url);
    return doc ? ok(change(doc, body)) : fail(404, `${name} not found`);
  };
  const act = (change: (doc: Doc, body: unknown) => Doc) => outcomeReply(outcome, one(change));
  const id = "([^/?]+)";
  return [
    {
      method: "GET",
      path: new RegExp(`^${path}(\\?.*)?$`),
      reply: (req) => {
        const q = req.url.searchParams;
        const search = (q.get("search") ?? "").toLowerCase();
        const found = rows.filter(
          (r) =>
            (!q.get("status") || r.status === q.get("status")) &&
            (!q.get("invoiceId") || r.invoiceId === q.get("invoiceId")) &&
            (!search || `${r.number} ${r.customerName}`.toLowerCase().includes(search)),
        );
        return pageOf(found)(req);
      },
    },
    { method: "GET", path: new RegExp(`^${path}/${id}$`), reply: one((d) => d) },
    {
      method: "POST",
      path: new RegExp(`^${path}(/from-quotation/${id})?$`),
      reply: outcomeReply(outcome, ({ body }) => ok({ ...rows[0], status: "DRAFT", ...(body as object) })),
    },
    { method: "PUT", path: new RegExp(`^${path}/${id}$`), reply: act((d, body) => ({ ...d, ...(body as object) })) },
    { method: "PUT", path: new RegExp(`^${path}/${id}/submit$`), reply: act((d) => ({ ...d, status: "SUBMITTED" })) },
    { method: "PUT", path: new RegExp(`^${path}/${id}/approve$`), reply: act((d) => ({ ...d, status: "APPROVED" })) },
    {
      method: "PUT",
      path: new RegExp(`^${path}/${id}/reject$`),
      reply: act((d, body) => ({ ...d, status: "REJECTED", rejectReason: (body as { reason?: string })?.reason ?? null })),
    },
    { method: "DELETE", path: new RegExp(`^${path}/${id}$`), reply: outcomeReply(outcome, () => ok()) },
  ];
}
