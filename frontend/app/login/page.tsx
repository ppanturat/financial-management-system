"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth-provider";
import { ApiError } from "@/lib/api";

function loginErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Email or password is incorrect. Check them and try again.";
    if (err.status === 403) return "This account is disabled. Ask an admin to turn it back on.";
    if (err.status === 400) return "Enter a valid email address and your password.";
    if (err.status >= 500)
      return "Something went wrong on the server. Try again in a moment. If it keeps happening, tell the team.";
    return "Sign in didn't work. Wait a moment and try again.";
  }
  return "Could not reach the server. Check your connection and try again.";
}

export default function LoginPage() {
  const { status, login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [prevStatus, setPrevStatus] = useState(status);

  // cacheComponents keeps this page's state after navigating away, so clear it on logout.
  if (status !== prevStatus) {
    setPrevStatus(status);
    if (status === "unauthenticated") {
      setPassword("");
      setError(null);
    }
  }

  useEffect(() => {
    if (status === "authenticated") router.replace("/dashboard");
  }, [status, router]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      router.replace("/dashboard");
    } catch (err) {
      setError(loginErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-backdrop p-4">
      <div className="w-full max-w-sm rounded-2xl bg-card p-8 shadow-sm">
        <Image src="/mascot.png" alt="" width={160} height={160} className="mx-auto mb-4 rounded-xl" />
        <h1 className="text-[30px] font-semibold leading-tight text-forest-900">Sign in</h1>
        <p className="mt-1 text-sm text-muted">Financial Management System</p>

        <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium">Email</span>
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 rounded-xl border border-line px-3 text-base outline-none placeholder:text-muted md:text-[15px] focus-visible:ring-2 focus-visible:ring-lavender-500"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 rounded-xl border border-line px-3 text-base outline-none md:text-[15px] focus-visible:ring-2 focus-visible:ring-lavender-500"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !email || !password}
            className="h-11 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 font-semibold text-forest-900 outline-none focus-visible:ring-2 focus-visible:ring-lavender-500 disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}
