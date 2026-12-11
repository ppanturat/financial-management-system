"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/components/auth-provider";

/** Hides admin pages from users in the UI. The backend enforces the real check. */
export function AdminOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== "ADMIN") {
    return <p className="text-[15px] text-muted">Admins only.</p>;
  }
  return <>{children}</>;
}
