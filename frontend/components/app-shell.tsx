"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Ellipsis, LogOut, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import {
  adminNav,
  isActive,
  mainNav,
  mobileTabs,
  type NavItem,
} from "@/components/nav-items";

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-lavender-500";

/** Logged-in app shell: sidebar on desktop, bottom tab bar on mobile (DESIGN.md Layout). */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 bg-surface">
      <Sidebar />
      <main className="min-w-0 flex-1 p-4 pb-28 md:p-8">{children}</main>
      <MobileTabBar />
    </div>
  );
}

function NavLink({
  item,
  pathname,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  onNavigate?: () => void;
}) {
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium ${focusRing} ${
        active
          ? "bg-gradient-to-r from-forest-700 to-forest-900 text-white"
          : "text-text hover:bg-surface"
      }`}
    >
      <Icon size={20} aria-hidden />
      {item.label}
    </Link>
  );
}

function AdminLabel() {
  return (
    <p className="mt-6 mb-2 px-3 text-xs font-semibold tracking-wide text-muted">
      ADMIN
    </p>
  );
}

function UserBlock() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <div className="border-t border-line pt-4">
      <p className="truncate px-1 text-[15px] font-medium">{user.name}</p>
      <p className="px-1 text-xs text-muted">
        {user.role === "ADMIN" ? "Admin" : "User"}
      </p>
      <button
        type="button"
        onClick={() => void logout()}
        className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-card font-medium ${focusRing}`}
      >
        <LogOut size={18} aria-hidden />
        Log out
      </button>
    </div>
  );
}

function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-card p-4 md:flex">
      <p className="mb-6 px-3 text-base font-semibold text-forest-900">FMS</p>
      <nav aria-label="Main" className="flex flex-1 flex-col overflow-y-auto">
        <div className="flex flex-col gap-1">
          {mainNav.map((item) => (
            <NavLink key={item.href} item={item} pathname={pathname} />
          ))}
        </div>
        {isAdmin && (
          <>
            <AdminLabel />
            <div className="flex flex-col gap-1">
              {adminNav.map((item) => (
                <NavLink key={item.href} item={item} pathname={pathname} />
              ))}
            </div>
          </>
        )}
      </nav>
      <UserBlock />
    </aside>
  );
}

function MobileTabBar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [moreOpen, setMoreOpen] = useState(false);

  const moreMain = mainNav.filter(
    (i) => !mobileTabs.some((t) => t.href === i.href),
  );
  const moreItems = [...moreMain, ...(isAdmin ? adminNav : [])];
  const moreActive = moreItems.some((i) => isActive(pathname, i.href));

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moreOpen]);

  const close = () => setMoreOpen(false);

  return (
    <div className="md:hidden">
      {moreOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30"
          onClick={close}
          aria-hidden
        />
      )}
      {moreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="More"
          className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl bg-card p-4 pb-6 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="px-1 text-base font-semibold text-forest-900">More</p>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className={`flex size-11 items-center justify-center rounded-xl ${focusRing}`}
            >
              <X size={20} aria-hidden />
            </button>
          </div>
          <nav aria-label="More" className="flex flex-col gap-1">
            {moreMain.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                pathname={pathname}
                onNavigate={close}
              />
            ))}
            {isAdmin && (
              <>
                <AdminLabel />
                {adminNav.map((item) => (
                  <NavLink
                    key={item.href}
                    item={item}
                    pathname={pathname}
                    onNavigate={close}
                  />
                ))}
              </>
            )}
          </nav>
          <div className="mt-4">
            <UserBlock />
          </div>
        </div>
      )}

      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-card px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        {mobileTabs.map((item) => (
          <TabLink key={item.href} item={item} active={isActive(pathname, item.href)} />
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen((o) => !o)}
          aria-expanded={moreOpen}
          className={`flex min-h-11 flex-col items-center gap-1 rounded-xl text-xs font-medium ${focusRing}`}
        >
          <TabIcon icon={Ellipsis} active={moreActive || moreOpen} />
          More
        </button>
      </nav>
    </div>
  );
}

function TabIcon({ icon: Icon, active }: { icon: NavItem["icon"]; active: boolean }) {
  return (
    <span
      className={`flex h-8 w-14 items-center justify-center rounded-full ${
        active
          ? "bg-gradient-to-r from-forest-700 to-forest-900 text-white"
          : "text-muted"
      }`}
    >
      <Icon size={20} aria-hidden />
    </span>
  );
}

function TabLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 flex-col items-center gap-1 rounded-xl text-xs font-medium ${focusRing} ${
        active ? "text-forest-900" : "text-muted"
      }`}
    >
      <TabIcon icon={item.icon} active={active} />
      {item.label}
    </Link>
  );
}
