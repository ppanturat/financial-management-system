"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useAuth } from "@/components/auth-provider";

/** Hides admin pages from users in the UI. The backend enforces the real check. */
export function AdminOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== "ADMIN") {
    return (
      <p className="text-[15px] text-muted">
        Only an admin can open this page.{" "}
        <Link href="/dashboard" className="font-semibold text-lavender-text underline">
          Go to the dashboard
        </Link>
      </p>
    );
  }
  return <>{children}</>;
}
