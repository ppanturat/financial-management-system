"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ErrorBanner } from "@/components/doc/error-banner";
import { authApi, setAuthFailureHandler, type User } from "@/lib/api";

/** "error": the session check failed (5xx or network), so we don't know yet. Not the same as logged out. */
type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "error";

type AuthContextValue = {
  status: AuthStatus;
  user: User | null;
  /** Why the session check failed, when status is "error". */
  error: unknown;
  /** Checks the session again after an error. */
  retry: () => void;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  /** Replaces the stored user object, e.g. after an admin edits their own row. Nothing else changes. */
  updateUser: (user: User) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Restores the session from the refresh cookie on page load (D12). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const signedOut = useCallback(() => {
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  useEffect(() => {
    setAuthFailureHandler(() => {
      signedOut();
      router.replace("/login");
    });

    let active = true;
    authApi.refresh().then(
      (session) => {
        if (!active) return;
        setError(null);
        if (session) {
          setUser(session.user);
          setStatus("authenticated");
        } else {
          signedOut();
        }
      },
      (err: unknown) => {
        // Server down or offline: keep the user on this page with an error, not on Login.
        if (!active) return;
        setError(err);
        setStatus("error");
      },
    );
    return () => {
      active = false;
    };
  }, [router, signedOut, attempt]);

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user } = await authApi.login(email, password);
    setUser(user);
    setStatus("authenticated");
    return user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Already logged out on the server, or offline: clear locally anyway.
    }
    signedOut();
    router.replace("/login");
  }, [router, signedOut]);

  const updateUser = useCallback((next: User) => setUser(next), []);

  const value = useMemo(
    () => ({ status, user, error, retry, login, logout, updateUser }),
    [status, user, error, retry, login, logout, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/**
 * Shows children only to a logged-in user; sends everyone else to /login.
 * Client-side only: the refresh cookie is scoped to /api/auth, so pages can't check it on the server.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, error, retry } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  if (status === "error") return <AuthError error={error} onRetry={retry} />;
  if (status !== "authenticated") {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted">
        Loading...
      </div>
    );
  }
  return <>{children}</>;
}

/** Shown instead of a page when the session check failed (5xx or network). */
export function AuthError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="flex flex-1 items-start justify-center p-4 md:p-8">
      <div className="w-full max-w-xl">
        <ErrorBanner error={error} onRetry={onRetry} />
      </div>
    </div>
  );
}
