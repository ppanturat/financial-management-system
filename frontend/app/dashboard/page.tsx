"use client";

import { RequireAuth, useAuth } from "@/components/auth-provider";

// Placeholder until the app layout and real dashboard exist.
function Dashboard() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 bg-backdrop p-8">
      <div className="w-full max-w-sm rounded-2xl bg-card p-8 shadow-sm">
        <h1 className="text-[30px] font-semibold text-forest-900">Dashboard</h1>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
          <dt className="text-muted">Name</dt>
          <dd>{user.name}</dd>
          <dt className="text-muted">Role</dt>
          <dd>{user.role === "ADMIN" ? "Admin" : "User"}</dd>
        </dl>
        <button
          type="button"
          onClick={() => void logout()}
          className="mt-6 h-11 w-full rounded-xl border border-line bg-card font-medium outline-none focus-visible:ring-2 focus-visible:ring-lavender-500"
        >
          Log out
        </button>
      </div>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <RequireAuth>
      <Dashboard />
    </RequireAuth>
  );
}
