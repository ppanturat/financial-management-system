import {
  Bell,
  Building2,
  FileText,
  History,
  House,
  LayoutDashboard,
  Palette,
  Receipt,
  ScrollText,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const mainNav: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/quotations", label: "Quotations", icon: FileText },
  { href: "/invoices", label: "Invoices", icon: ScrollText },
  { href: "/receipts", label: "Receipts", icon: Receipt },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings/profile", label: "Profile", icon: UserRound },
];

export const adminNav: NavItem[] = [
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/activity-logs", label: "Activity logs", icon: History },
  { href: "/settings/company", label: "Company settings", icon: Building2 },
  { href: "/settings/template", label: "Print template", icon: Palette },
];

/** Mobile tab bar (DESIGN.md Layout). "More" holds everything else. */
export const mobileTabs: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: House },
  { href: "/quotations", label: "Quotations", icon: FileText },
  { href: "/invoices", label: "Invoices", icon: ScrollText },
  { href: "/receipts", label: "Receipts", icon: Receipt },
];

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}
