"use client";

import { useEffect, useState } from "react";
import { Plus, Search, Users } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { ErrorBanner } from "@/components/doc/error-banner";
import { Button, Card, buttonClass, inputClass } from "@/components/doc/ui";
import { PageTitle } from "@/components/page-title";
import { EditUserDialog, NewUserDialog } from "@/components/users/user-dialogs";
import { listUsers, type User } from "@/lib/users-api";
import { useLoad } from "@/lib/use-load";

const PAGE_SIZE = 20;

type Open = { kind: "new" } | { kind: "edit"; user: User } | null;

export function UsersScreen() {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open>(null);

  // Wait for a pause in typing before asking the server.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const { data, error, loading, reload } = useLoad(
    (signal) => listUsers({ page, pageSize: PAGE_SIZE, search }, signal),
    `${page}|${search}`,
  );

  const rows = data?.data ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function saved() {
    setOpen(null);
    reload();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <PageTitle>Users</PageTitle>
          <p className="mt-0.5 text-sm text-muted">Everyone who can log in, and their role.</p>
        </div>
        <Button variant="primary" onClick={() => setOpen({ kind: "new" })}>
          <Plus size={18} aria-hidden />
          New user
        </Button>
      </div>

      <div className="relative min-w-60 sm:max-w-sm">
        <label htmlFor="user-search" className="sr-only">
          Search users
        </label>
        <Search
          size={18}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
        />
        <input
          id="user-search"
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search name or email"
          className={`${inputClass()} h-11 pl-10`}
        />
      </div>

      <ErrorBanner error={error} onRetry={reload} />

      {rows.length === 0 && !loading && !error ? (
        <Card className="flex min-h-72 flex-col items-center justify-center gap-3 text-center">
          <span className="flex size-16 items-center justify-center rounded-[20px] bg-lavender-50 text-lavender-text">
            <Users size={30} aria-hidden />
          </span>
          <p className="text-lg font-semibold">No users match</p>
          <p className="max-w-sm text-sm text-muted">Try a different name or email.</p>
          <button
            type="button"
            onClick={() => {
              setInput("");
              setSearch("");
              setPage(1);
            }}
            className={buttonClass("secondary")}
          >
            Clear search
          </button>
        </Card>
      ) : (
        <div className={loading ? "opacity-60 transition-opacity" : ""} aria-busy={loading}>
          <DesktopTable rows={rows} onEdit={(user) => setOpen({ kind: "edit", user })} />
          <MobileCards rows={rows} onEdit={(user) => setOpen({ kind: "edit", user })} />
        </div>
      )}

      {total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <span>
            {(page - 1) * PAGE_SIZE + 1}-{Math.min(page * PAGE_SIZE, total)} of {total}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className={buttonClass("secondary")}
            >
              Previous
            </button>
            <span aria-live="polite">
              Page {page} of {pages}
            </span>
            <button
              type="button"
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
              className={buttonClass("secondary")}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      {open?.kind === "new" ? <NewUserDialog onClose={() => setOpen(null)} onSaved={saved} /> : null}
      {open?.kind === "edit" ? (
        <EditUserDialog key={open.user.id} user={open.user} onClose={() => setOpen(null)} onSaved={saved} />
      ) : null}
    </div>
  );
}

// Green and grey from DESIGN.md status colours (Approved / Draft).
function ActiveBadge({ active }: { active: boolean }) {
  const s = active
    ? { label: "Active", text: "#1D6B33", bg: "#E1F4E3", dot: "#2E9E4F" }
    : { label: "Inactive", text: "#4E5A63", bg: "#EEF1F3", dot: "#C9CFCB" };
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap"
      style={{ color: s.text, backgroundColor: s.bg }}
    >
      <span className="size-2 rounded-full" style={{ backgroundColor: s.dot }} aria-hidden />
      {s.label}
    </span>
  );
}

const roleLabel = (role: User["role"]) => (role === "ADMIN" ? "Admin" : "User");

function NameCell({ user }: { user: User }) {
  const { user: me } = useAuth();
  return (
    <span className="font-semibold">
      {user.name}
      {me?.id === user.id ? <span className="font-normal text-muted"> (you)</span> : null}
    </span>
  );
}

function EditButton({ user, onEdit }: { user: User; onEdit: (u: User) => void }) {
  return (
    <Button variant="accent" className="h-10 px-3.5" onClick={() => onEdit(user)}>
      Edit
      <span className="sr-only"> {user.name}</span>
    </Button>
  );
}

const th =
  "bg-[#F4F6F3] px-3.5 py-3 text-left text-[13px] font-medium text-[#5F6B66] first:rounded-tl-[14px] last:rounded-tr-[14px]";
const td = "border-b border-[#EEF0EE] px-3.5 py-3.5 align-middle text-sm";

function DesktopTable({ rows, onEdit }: { rows: User[]; onEdit: (u: User) => void }) {
  if (rows.length === 0) return null;
  return (
    <div className="hidden overflow-x-auto rounded-[22px] border border-[#E7EAE7] bg-card md:block">
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th scope="col" className={th}>Name</th>
            <th scope="col" className={th}>Email</th>
            <th scope="col" className={th}>Role</th>
            <th scope="col" className={th}>Status</th>
            <th scope="col" className={th}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((u) => (
            <tr key={u.id}>
              <td className={td}><NameCell user={u} /></td>
              <td className={`${td} break-all`}>{u.email}</td>
              <td className={td}>{roleLabel(u.role)}</td>
              <td className={td}><ActiveBadge active={u.isActive} /></td>
              <td className={td}><EditButton user={u} onEdit={onEdit} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MobileCards({ rows, onEdit }: { rows: User[]; onEdit: (u: User) => void }) {
  return (
    <ul className="flex flex-col gap-3 md:hidden">
      {rows.map((u) => (
        <li
          key={u.id}
          className="flex flex-col gap-2 rounded-[18px] border border-[#E7EAE7] bg-card px-4 py-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <NameCell user={u} />
            <ActiveBadge active={u.isActive} />
          </div>
          <p className="text-sm break-all">{u.email}</p>
          <p className="text-xs text-muted">{roleLabel(u.role)}</p>
          <EditButton user={u} onEdit={onEdit} />
        </li>
      ))}
    </ul>
  );
}
