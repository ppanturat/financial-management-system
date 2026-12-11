"use client";

import { AppShell } from "@/components/app-shell";
import { RequireAuth } from "@/components/auth-provider";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <RequireAuth>
      <AppShell>{children}</AppShell>
    </RequireAuth>
  );
}
