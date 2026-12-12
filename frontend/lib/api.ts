// The one place the frontend talks to the backend (docs/api.md).
// Every call goes to /api/*, which Next.js rewrites to the backend (D12).
// Feature modules add their typed functions below the base.

// ---------- Types (docs/api.md) ----------

export type Role = "ADMIN" | "USER";

export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  lineLinked: boolean;
};

export type AuthResponse = { accessToken: string; user: User };

export type ApiErrorBody = {
  statusCode: number;
  message: string | string[];
  error?: string;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody | null,
  ) {
    const msg = body?.message;
    super(Array.isArray(msg) ? msg.join(", ") : (msg ?? `Request failed (${status})`));
    this.name = "ApiError";
  }
}

// ---------- Access token: memory only, never localStorage (D12) ----------

let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

// Called when a request gets 401 and refreshing fails. AuthProvider sets it
// (clears the user and goes to /login with the Next.js router).
let onAuthFailure: () => void = () => {};

export function setAuthFailureHandler(handler: () => void): void {
  onAuthFailure = handler;
}

// ---------- Refresh: one request at a time, shared by all callers ----------

let refreshing: Promise<AuthResponse | null> | null = null;

/**
 * Uses the httpOnly refresh cookie to get a new access token.
 * Null only when the server says we are logged out (401 or 403).
 * Throws ApiError on any other failure and keeps the current token, so the page can show an error
 * instead of going to Login. A network error throws ApiError with status 0.
 */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= (async () => {
    try {
      let res: Response;
      try {
        res = await fetch("/api/auth/refresh", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
        });
      } catch {
        throw new ApiError(0, { statusCode: 0, message: "Couldn't reach the server" });
      }
      if (res.status === 401 || res.status === 403) {
        setAccessToken(null);
        return null;
      }
      if (!res.ok) throw await toError(res);
      const data = (await res.json()) as AuthResponse;
      setAccessToken(data.accessToken);
      return data;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

// ---------- Base request ----------

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

// These must never trigger the refresh-and-retry loop.
const NO_RETRY = new Set(["/auth/login", "/auth/refresh"]);

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  // A FormData body is sent as is: the browser adds Content-Type with the multipart boundary.
  const form = opts.body instanceof FormData ? opts.body : null;
  if (opts.body !== undefined && !form) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return fetch(`/api${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: form ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
    credentials: "same-origin",
    cache: "no-store",
    signal: opts.signal,
  });
}

async function toError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
  return new ApiError(res.status, body);
}

/**
 * Calls the backend. `path` is the backend path, e.g. "/quotation/123".
 * On 401: refreshes once and retries; if the refresh says logged out, goes to /login.
 * If the refresh itself fails (5xx, network), its ApiError is thrown and the session is kept.
 */
export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  let res = await send(path, opts);

  if (res.status === 401 && !NO_RETRY.has(path)) {
    const session = await refreshSession();
    if (session) res = await send(path, opts);
    if (!session || res.status === 401) {
      setAccessToken(null);
      onAuthFailure();
      throw await toError(res);
    }
  }

  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// ---------- Auth ----------

export const authApi = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const data = await api<AuthResponse>("/auth/login", {
      method: "POST",
      body: { email, password },
    });
    setAccessToken(data.accessToken);
    return data;
  },

  refresh: refreshSession,

  async logout(): Promise<void> {
    try {
      await api<void>("/auth/logout", { method: "POST" });
    } finally {
      setAccessToken(null);
    }
  },

  me(): Promise<User> {
    return api<User>("/auth/me");
  },
};
