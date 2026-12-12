"use client";

import { AppShell } from "@/components/app-shell";
import { RequireAuth } from "@/components/auth-provider";
import { UnreadProvider } from "@/components/unread-provider";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <RequireAuth>
      <UnreadProvider>
        <AppShell>{children}</AppShell>
      </UnreadProvider>
    </RequireAuth>
  );
}
