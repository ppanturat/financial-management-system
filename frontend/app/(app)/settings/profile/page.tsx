"use client";

import { useAuth } from "@/components/auth-provider";
import { Card } from "@/components/doc/ui";
import { PageTitle } from "@/components/page-title";
import { LineCard } from "@/components/settings/line-card";

export default function Page() {
  const { user } = useAuth();
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <PageTitle>Profile</PageTitle>
      {user ? (
        <Card title="Account">
          <dl className="grid gap-3 text-sm sm:grid-cols-[120px_1fr]">
            <dt className="text-[13px] font-medium text-muted">Name</dt>
            <dd>{user.name}</dd>
            <dt className="text-[13px] font-medium text-muted">Email</dt>
            <dd className="break-all">{user.email}</dd>
            <dt className="text-[13px] font-medium text-muted">Role</dt>
            <dd>{user.role === "ADMIN" ? "Admin" : "User"}</dd>
          </dl>
        </Card>
      ) : null}
      <LineCard />
    </div>
  );
}
