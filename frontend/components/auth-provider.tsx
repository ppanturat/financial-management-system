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
import { authApi, setAuthFailureHandler, type User } from "@/lib/api";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

type AuthContextValue = {
  status: AuthStatus;
  user: User | null;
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
    void authApi.refresh().then((session) => {
      if (!active) return;
      if (session) {
        setUser(session.user);
        setStatus("authenticated");
      } else {
        signedOut();
      }
    });
    return () => {
      active = false;
    };
  }, [router, signedOut]);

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
    () => ({ status, user, login, logout, updateUser }),
    [status, user, login, logout, updateUser],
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
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  if (status !== "authenticated") {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted">
        Loading...
      </div>
    );
  }
  return <>{children}</>;
}
