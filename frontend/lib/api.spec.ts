import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, authApi, getAccessToken, setAccessToken, setAuthFailureHandler } from "./api";

type Reply = { status?: number; body?: unknown };
const reply = ({ status = 200, body }: Reply = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const user = { id: "u1", name: "A", email: "a@x.test", role: "USER", isActive: true, lineLinked: false };

let fetchMock: ReturnType<typeof vi.fn>;
const calls = () => fetchMock.mock.calls.map(([url, init]) => ({ url: String(url), ...(init as RequestInit) }));

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  setAccessToken(null);
  setAuthFailureHandler(() => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("api()", () => {
  it("calls /api<path> with the bearer token and parses JSON", async () => {
    setAccessToken("tok");
    fetchMock.mockResolvedValueOnce(reply({ body: { ok: 1 } }));
    expect(await api<{ ok: number }>("/quotation/1")).toEqual({ ok: 1 });
    const [c] = calls();
    expect(c.url).toBe("/api/quotation/1");
    expect(c.method).toBe("GET");
    expect((c.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("sends JSON bodies with a content type, and no token header when logged out", async () => {
    fetchMock.mockResolvedValueOnce(reply({ body: {} }));
    await api("/quotation", { method: "POST", body: { a: 1 } });
    const [c] = calls();
    const headers = c.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers.Authorization).toBeUndefined();
    expect(c.body).toBe('{"a":1}');
  });

  it("sends FormData as is, without a content type (the browser adds the boundary)", async () => {
    fetchMock.mockResolvedValueOnce(reply({ body: {} }));
    const form = new FormData();
    form.append("file", new Blob(["x"]), "logo.png");
    await api("/settings/company/logo", { method: "POST", body: form });
    const [c] = calls();
    expect((c.headers as Record<string, string>)["Content-Type"]).toBeUndefined();
    expect(c.body).toBe(form);
  });

  it("returns undefined for 204", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await api("/quotation/1", { method: "DELETE" })).toBeUndefined();
  });
});

describe("errors", () => {
  it("throws ApiError with the status and the backend message", async () => {
    fetchMock.mockResolvedValueOnce(reply({ status: 409, body: { statusCode: 409, message: "Over the cap" } }));
    const err = await api("/invoice").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(409);
    expect((err as ApiError).message).toBe("Over the cap");
  });

  it("joins a list of validation messages", async () => {
    fetchMock.mockResolvedValueOnce(reply({ status: 400, body: { statusCode: 400, message: ["a is bad", "b is bad"] } }));
    const err = (await api("/quotation", { method: "POST", body: {} }).catch((e: unknown) => e)) as ApiError;
    expect(err.message).toBe("a is bad, b is bad");
  });

  it("still throws ApiError when the body is not JSON", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 502 }));
    const err = (await api("/x").catch((e: unknown) => e)) as ApiError;
    expect(err.status).toBe(502);
    expect(err.message).toBe("Request failed (502)");
  });
});

describe("401 handling", () => {
  it("refreshes once, retries with the new token and returns the result", async () => {
    setAccessToken("old");
    fetchMock
      .mockResolvedValueOnce(reply({ status: 401, body: { statusCode: 401, message: "Unauthorized" } }))
      .mockResolvedValueOnce(reply({ body: { accessToken: "new", user } }))
      .mockResolvedValueOnce(reply({ body: { id: "q1" } }));
    expect(await api("/quotation/q1")).toEqual({ id: "q1" });
    expect(calls().map((c) => c.url)).toEqual(["/api/quotation/q1", "/api/auth/refresh", "/api/quotation/q1"]);
    expect((calls()[2].headers as Record<string, string>).Authorization).toBe("Bearer new");
    expect(getAccessToken()).toBe("new");
  });

  it("clears the token, calls the auth failure handler and throws when refresh fails", async () => {
    const onFail = vi.fn();
    setAuthFailureHandler(onFail);
    setAccessToken("old");
    fetchMock
      .mockResolvedValueOnce(reply({ status: 401, body: { statusCode: 401, message: "Unauthorized" } }))
      .mockResolvedValueOnce(reply({ status: 401, body: { statusCode: 401, message: "No session" } }));
    await expect(api("/quotation")).rejects.toMatchObject({ status: 401 });
    expect(onFail).toHaveBeenCalledOnce();
    expect(getAccessToken()).toBeNull();
  });

  it("does not loop when the retry is also 401", async () => {
    const onFail = vi.fn();
    setAuthFailureHandler(onFail);
    fetchMock
      .mockResolvedValueOnce(reply({ status: 401, body: { statusCode: 401, message: "x" } }))
      .mockResolvedValueOnce(reply({ body: { accessToken: "new", user } }))
      .mockResolvedValueOnce(reply({ status: 401, body: { statusCode: 401, message: "x" } }));
    await expect(api("/quotation")).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(onFail).toHaveBeenCalledOnce();
  });

  it("does not try to refresh after a failed login (wrong password is a plain 401)", async () => {
    fetchMock.mockResolvedValueOnce(reply({ status: 401, body: { statusCode: 401, message: "Wrong email or password" } }));
    await expect(authApi.login("a@x.test", "bad")).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shares one refresh between requests that fail at the same time", async () => {
    setAccessToken("old");
    let refreshCalls = 0;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === "/api/auth/refresh") {
        refreshCalls += 1;
        return reply({ body: { accessToken: "new", user } });
      }
      const token = (init?.headers as Record<string, string>).Authorization;
      return token === "Bearer new" ? reply({ body: { ok: true } }) : reply({ status: 401, body: { statusCode: 401, message: "x" } });
    });
    await Promise.all([api("/a"), api("/b"), api("/c")]);
    expect(refreshCalls).toBe(1);
  });
});

describe("authApi.login", () => {
  it("keeps the access token in memory", async () => {
    fetchMock.mockResolvedValueOnce(reply({ body: { accessToken: "abc", user } }));
    const res = await authApi.login("a@x.test", "pw");
    expect(res.user.id).toBe("u1");
    expect(getAccessToken()).toBe("abc");
    expect(localStorage.length).toBe(0); // D12: never localStorage
  });
});
