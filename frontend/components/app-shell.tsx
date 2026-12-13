"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Bell, Ellipsis, LogOut, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { badgeText, unreadLabel, useUnread } from "@/components/unread-provider";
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
      <main className="min-w-0 flex-1 p-4 pb-28 md:p-8">
        <Header />
        {children}
      </main>
      <MobileTabBar />
    </div>
  );
}

/** Top row of every page: the notifications bell, top right (DESIGN.md Layout). */
function Header() {
  return (
    <header className="-mt-1 mb-2 flex justify-end md:-mt-4">
      <NotificationBell />
    </header>
  );
}

/** Bell with a red unread count (9+ above 9), linking to /notifications. */
function NotificationBell() {
  const { unread } = useUnread();
  return (
    <Link
      href="/notifications"
      aria-label={unreadLabel(unread)}
      className={`relative flex size-11 items-center justify-center rounded-xl border border-line bg-card text-forest-900 hover:bg-surface ${focusRing}`}
    >
      <Bell size={20} aria-hidden />
      {unread ? (
        <span
          aria-hidden
          className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#D93A2F] px-1 text-[11px] leading-none font-semibold text-white ring-2 ring-surface"
        >
          {badgeText(unread)}
        </span>
      ) : null}
    </Link>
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
  const { unread } = useUnread();
  const count = item.href === "/notifications" && unread ? unread : 0;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={count ? unreadLabel(count) : undefined}
      className={`flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium ${focusRing} ${
        active
          ? "bg-gradient-to-r from-forest-700 to-forest-900 text-white"
          : "text-text hover:bg-surface"
      }`}
    >
      <Icon size={20} aria-hidden />
      {item.label}
      {count ? (
        <span
          aria-hidden
          className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#D93A2F] px-1.5 text-[11px] font-semibold text-white"
        >
          {badgeText(count)}
        </span>
      ) : null}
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
        // DESIGN.md: red on hover, keyboard focus and press. Text #B3261E on #FDE6E4 is 5.5:1
        // (#D93A2F text would be 3.8:1), so #D93A2F is the border.
        className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-card font-medium transition-colors hover:border-[#D93A2F] hover:bg-danger-bg hover:text-danger focus-visible:border-[#D93A2F] focus-visible:bg-danger-bg focus-visible:text-danger active:border-[#D93A2F] active:bg-danger-bg active:text-danger ${focusRing}`}
      >
        <LogOut size={18} aria-hidden />
        Sign out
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
      <p className="mb-6 flex items-center gap-2.5 px-3 text-base font-semibold text-forest-900">
        <Image src="/mascot.png" alt="" width={44} height={44} className="rounded-md" />
        FMS
      </p>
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
  const { unread } = useUnread();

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
          aria-label={unread ? `More, ${unread} unread notifications` : undefined}
          className={`flex min-h-11 flex-col items-center gap-1 rounded-xl text-xs font-medium ${focusRing}`}
        >
          <span className="relative">
            <TabIcon icon={Ellipsis} active={moreActive || moreOpen} />
            {unread ? (
              <span aria-hidden className="absolute top-0 right-2 size-2.5 rounded-full bg-[#D93A2F] ring-2 ring-card" />
            ) : null}
          </span>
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
