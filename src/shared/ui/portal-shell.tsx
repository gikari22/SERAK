"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarBlank,
  CheckSquareOffset,
  GearSix,
  House,
  Package,
  Ticket,
  UsersThree,
} from "@phosphor-icons/react/ssr";
import type { UserRole } from "@/shared/constants/roles";
import { ROLE_LABELS } from "@/shared/lib/format";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";

interface NavItem {
  href: string;
  label: string;
  mobileLabel: string;
  icon: "home" | "assets" | "requests" | "approvals" | "tickets" | "employees" | "settings";
  roles: readonly UserRole[];
}

const SIDEBAR_NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/dashboard",
    label: "Beranda",
    mobileLabel: "Beranda",
    icon: "home",
    roles: ["employee", "lead", "hr_ga", "admin"],
  },
  {
    href: "/assets",
    label: "Aset & Pinjaman",
    mobileLabel: "Aset",
    icon: "assets",
    roles: ["employee", "lead", "hr_ga", "admin"],
  },
  {
    href: "/requests",
    label: "Pengajuan HR",
    mobileLabel: "Ajukan",
    icon: "requests",
    roles: ["employee", "lead", "hr_ga", "admin"],
  },
  {
    href: "/approvals",
    label: "Inbox Approval",
    mobileLabel: "Inbox",
    icon: "approvals",
    roles: ["lead", "hr_ga", "admin"],
  },
  {
    href: "/tickets",
    label: "Tiket Divisi",
    mobileLabel: "Tiket",
    icon: "tickets",
    roles: ["employee", "lead", "hr_ga", "admin"],
  },
  {
    href: "/hr/employees",
    label: "Karyawan & CSV",
    mobileLabel: "Karyawan",
    icon: "employees",
    roles: ["hr_ga", "admin"],
  },
  {
    href: "/admin/settings",
    label: "Pengaturan",
    mobileLabel: "Setelan",
    icon: "settings",
    roles: ["admin"],
  },
];

const MOBILE_NAV_BY_ROLE: Record<UserRole, readonly string[]> = {
  employee: ["/dashboard", "/assets", "/requests", "/tickets"],
  lead: ["/dashboard", "/assets", "/requests", "/approvals", "/tickets"],
  hr_ga: ["/dashboard", "/assets", "/approvals", "/hr/employees", "/tickets"],
  admin: ["/dashboard", "/assets", "/hr/employees", "/admin/settings"],
};

function NavIcon({
  icon,
  active,
  size = 20,
}: {
  icon: NavItem["icon"];
  active: boolean;
  size?: number;
}) {
  const weight = active ? "fill" : "regular";
  const props = { size, weight, "aria-hidden": true, className: "shrink-0" } as const;
  switch (icon) {
    case "home":
      return <House {...props} />;
    case "assets":
      return <Package {...props} />;
    case "requests":
      return <CalendarBlank {...props} />;
    case "approvals":
      return <CheckSquareOffset {...props} />;
    case "tickets":
      return <Ticket {...props} />;
    case "employees":
      return <UsersThree {...props} />;
    case "settings":
      return <GearSix {...props} />;
  }
}

export interface PortalShellProps {
  employee: ActiveEmployeeSession;
  unreadNotificationCount: number;
  logoutSlot: ReactNode;
  mobileLogoutSlot: ReactNode;
  children: ReactNode;
}

export function PortalShell({
  employee,
  unreadNotificationCount,
  logoutSlot,
  mobileLogoutSlot,
  children,
}: PortalShellProps) {
  const pathname = usePathname();
  const sidebarItems = SIDEBAR_NAV_ITEMS.filter((item) =>
    item.roles.includes(employee.role),
  );
  const mobileHrefs = MOBILE_NAV_BY_ROLE[employee.role];
  const mobileItems = mobileHrefs
    .map((href) => SIDEBAR_NAV_ITEMS.find((item) => item.href === href))
    .filter((item): item is NavItem => Boolean(item));

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Desktop Sidebar (240px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-700 font-heading text-base font-bold text-white">
            S
          </div>
          <div className="min-w-0">
            <p className="font-heading text-base font-bold leading-none text-slate-900">
              SERAK
            </p>
            <p className="mt-1 text-xs font-medium text-teal-800">
              {ROLE_LABELS[employee.role]}
            </p>
          </div>
        </div>

        <nav
          aria-label="Navigasi utama"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {sidebarItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={[
                  "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700",
                  active
                    ? "bg-teal-50 text-teal-800"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                ].join(" ")}
              >
                <NavIcon icon={item.icon} active={active} size={20} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-200 p-4">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {employee.fullName}
              </p>
              <p className="font-mono text-xs text-slate-600">{employee.nik}</p>
            </div>
            <div
              className="relative flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg text-slate-600"
              title="Notifikasi in-app"
            >
              <Bell size={20} weight="regular" aria-hidden="true" />
              <span className="sr-only" role="status" aria-atomic="true">
                {unreadNotificationCount} notifikasi belum dibaca
              </span>
              {unreadNotificationCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-orange-600 ring-2 ring-white"
                />
              ) : null}
            </div>
          </div>
          {logoutSlot}
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="lg:pl-60">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 font-heading text-sm font-bold text-white">
              S
            </div>
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-bold leading-tight text-slate-900">
                SERAK
              </p>
              <p className="truncate font-mono text-[11px] leading-tight text-slate-600">
                {employee.nik} · {ROLE_LABELS[employee.role]}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="relative flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-700">
              <Bell size={22} weight="regular" aria-hidden="true" />
              <span className="sr-only" role="status" aria-atomic="true">
                {unreadNotificationCount} notifikasi belum dibaca
              </span>
              {unreadNotificationCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-orange-600 ring-2 ring-white"
                />
              ) : null}
            </div>
            {mobileLogoutSlot}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-4 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-lg lg:hidden"
      >
        <ul className="grid auto-cols-fr grid-flow-col">
          {mobileItems.map((item) => {
            const active = isActive(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700",
                    active ? "text-teal-800" : "text-slate-600 hover:text-slate-900",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "flex h-7 w-12 items-center justify-center rounded-full",
                      active ? "bg-teal-50" : "",
                    ].join(" ")}
                  >
                    <NavIcon icon={item.icon} active={active} size={22} />
                  </span>
                  <span className="truncate">{item.mobileLabel}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
