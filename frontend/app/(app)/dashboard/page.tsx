"use client";

import { useAuth } from "@/components/auth-provider";
import { PageTitle } from "@/components/page-title";

// Placeholder until the real dashboard exists.
export default function DashboardPage() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      <PageTitle>Dashboard</PageTitle>
      <dl className="mt-4 grid w-fit grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
        <dt className="text-muted">Name</dt>
        <dd>{user.name}</dd>
        <dt className="text-muted">Role</dt>
        <dd>{user.role === "ADMIN" ? "Admin" : "User"}</dd>
      </dl>
    </>
  );
}
