"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { m } from "motion/react";
import {
  ArrowsLeftRight,
  CalendarBlank,
  CheckSquareOffset,
  Flask,
  GearSix,
  House,
  Megaphone,
  Package,
  Ticket,
  UsersThree,
} from "@phosphor-icons/react/ssr";
import type { UserRole } from "@/shared/constants/roles";
import { DEMO_BANNER_TEXT, isDemoMode } from "@/shared/lib/demo";
import { ROLE_LABELS } from "@/shared/lib/format";
import type { NotificationFeedItem } from "@/shared/lib/notifications";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import { NAV_INDICATOR_TRANSITION } from "@/shared/ui/motion-presets";
import { PageTransition } from "@/shared/ui/motion-provider";
import { logoutAction } from "@/features/auth/actions";
import {
  NotificationBellButton,
  NotificationPanel,
  useNotificationsCenter,
} from "@/features/notifications/components/notification-center";

interface NavItem {
  href: string;
  label: string;
  mobileLabel: string;
  icon:
    | "home"
    | "announcements"
    | "assets"
    | "requests"
    | "approvals"
    | "tickets"
    | "employees"
    | "settings";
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
    href: "/announcements",
    label: "Pengumuman & SOP",
    mobileLabel: "Info & SOP",
    icon: "announcements",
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
    href: "/assets",
    label: "Aset & Pinjaman",
    mobileLabel: "Aset",
    icon: "assets",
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
  employee: ["/dashboard", "/announcements", "/requests", "/tickets", "/assets"],
  lead: ["/dashboard", "/announcements", "/approvals", "/tickets", "/assets"],
  hr_ga: ["/dashboard", "/announcements", "/approvals", "/hr/employees", "/assets"],
  admin: ["/dashboard", "/announcements", "/hr/employees", "/admin/settings", "/assets"],
};

const HR_ADMIN_HREFS: readonly string[] = ["/hr/employees", "/admin/settings"];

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
  const props = {
    size,
    weight,
    "aria-hidden": true,
    className: "shrink-0",
  } as const;
  switch (icon) {
    case "home":
      return <House {...props} />;
    case "announcements":
      return <Megaphone {...props} />;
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
  unreadAnnouncementCount?: number;
  logoutSlot: ReactNode;
  mobileLogoutSlot: ReactNode;
  children: ReactNode;
  initialNotifications?: NotificationFeedItem[];
}

export function PortalShell({
  employee,
  unreadNotificationCount,
  unreadAnnouncementCount = 0,
  initialNotifications = [],
  logoutSlot,
  mobileLogoutSlot,
  children,
}: PortalShellProps) {
  const pathname = usePathname();
  const demoActive = isDemoMode();
  const notif = useNotificationsCenter(
    unreadNotificationCount,
    initialNotifications,
  );

  const sidebarItems = SIDEBAR_NAV_ITEMS.filter((item) =>
    item.roles.includes(employee.role),
  );
  const mobileHrefs = MOBILE_NAV_BY_ROLE[employee.role];
  const mobileItems = mobileHrefs
    .map((href) => SIDEBAR_NAV_ITEMS.find((item) => item.href === href))
    .filter((item): item is NavItem => Boolean(item));

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const groups = [
    {
      label: "Operasional",
      items: sidebarItems.filter((item) => !HR_ADMIN_HREFS.includes(item.href)),
    },
    {
      label: "HR & Admin",
      items: sidebarItems.filter((item) => HR_ADMIN_HREFS.includes(item.href)),
    },
  ].filter((group) => group.items.length > 0);

  const currentTitle =
    SIDEBAR_NAV_ITEMS.find((item) => isActive(item.href))?.label ?? "SERAK";

  return (
    <div className="min-h-screen bg-slate-50">
      <span className="sr-only" role="status" aria-atomic="true">
        {notif.unreadCount} notifikasi belum dibaca
      </span>

      {/* Desktop Sidebar (240px) — Dr. Doom Green */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-teal-700 text-white lg:flex">
        <div className="bg-blueprint flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-white/30 font-heading text-sm font-bold">
            S
          </div>
          <div className="min-w-0">
            <p className="font-heading text-base font-bold leading-none tracking-[0.18em]">
              SERAK
            </p>
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-teal-200">
              {ROLE_LABELS[employee.role]}
            </p>
          </div>
        </div>

        <nav
          aria-label="Navigasi utama"
          className="flex-1 space-y-5 overflow-y-auto py-4"
        >
          {groups.map((group) => (
            <div key={group.label}>
              <p className="label-micro px-5 pb-1.5 text-teal-300">
                {group.label}
              </p>
              <div>
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={[
                        "relative flex min-h-11 items-center gap-3 px-5 text-sm font-semibold transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white",
                        active
                          ? "bg-white/10 text-white"
                          : "text-teal-100 hover:bg-white/5 hover:text-white",
                      ].join(" ")}
                    >
                      {active ? (
                        <m.span
                          layoutId="portal-sidebar-active-indicator"
                          aria-hidden="true"
                          transition={NAV_INDICATOR_TRANSITION}
                          className="absolute inset-y-0 left-0 w-[3px] bg-white"
                        />
                      ) : null}
                      <NavIcon icon={item.icon} active={active} size={20} />
                      <span className="min-w-0 flex-1 truncate">
                        {item.label}
                      </span>
                      {item.href === "/announcements" &&
                      unreadAnnouncementCount > 0 ? (
                        <span
                          aria-label={`${unreadAnnouncementCount} pengumuman wajib baca belum dikonfirmasi`}
                          className="inline-flex min-w-5 items-center justify-center rounded-sm bg-amber-400 px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none tabular-nums text-slate-950"
                        >
                          {unreadAnnouncementCount > 99
                            ? "99+"
                            : unreadAnnouncementCount}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 px-5 py-4">
          <p className="truncate text-sm font-semibold text-white">
            {employee.fullName}
          </p>
          <p className="mt-0.5 font-mono text-xs tabular-nums text-teal-200">
            {employee.nik}
          </p>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="lg:pl-60">
        {demoActive ? (
          <div
            role="region"
            aria-label="Informasi Mode Demo"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 lg:px-8"
          >
            <p className="flex items-center gap-2 font-medium">
              <Flask
                size={15}
                weight="fill"
                aria-hidden="true"
                className="shrink-0 text-amber-700"
              />
              <span>{DEMO_BANNER_TEXT}</span>
            </p>
            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-amber-400 bg-white px-2.5 py-1 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                <ArrowsLeftRight
                  size={14}
                  weight="regular"
                  aria-hidden="true"
                />
                <span>Ganti Role / Keluar</span>
              </button>
            </form>
          </div>
        ) : null}

        {/* Desktop Topbar */}
        <header className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-8 lg:flex">
          <p className="font-heading text-lg font-bold tracking-tight text-slate-900">
            {currentTitle}
          </p>
          <div className="flex items-center gap-3">
            <NotificationBellButton
              unreadCount={notif.unreadCount}
              isOpen={notif.isOpen}
              onToggle={() => notif.setIsOpen((prev) => !prev)}
            />
            <div className="w-32">{logoutSlot}</div>
          </div>
        </header>

        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-teal-700 font-heading text-sm font-bold text-white">
              S
            </div>
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-bold leading-tight tracking-[0.14em] text-slate-900">
                SERAK
              </p>
              <p className="truncate font-mono text-[11px] leading-tight tabular-nums text-slate-600">
                {employee.nik} · {ROLE_LABELS[employee.role]}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <NotificationBellButton
              unreadCount={notif.unreadCount}
              isOpen={notif.isOpen}
              onToggle={() => notif.setIsOpen((prev) => !prev)}
            />
            {mobileLogoutSlot}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-4 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-8">
          <PageTransition routeKey={pathname}>{children}</PageTransition>
        </main>
      </div>

      {/* In-App Notification Popover/Drawer */}
      <NotificationPanel
        isOpen={notif.isOpen}
        onClose={() => notif.setIsOpen(false)}
        items={notif.items}
        unreadCount={notif.unreadCount}
        filter={notif.filter}
        onFilterChange={notif.setFilter}
        onMarkAsRead={notif.markAsRead}
        onMarkAllAsRead={notif.markAllAsRead}
      />

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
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
                    "relative flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700",
                    active
                      ? "text-teal-700"
                      : "text-slate-600 hover:text-slate-900",
                  ].join(" ")}
                >
                  {active ? (
                    <m.span
                      layoutId="portal-bottomnav-active-indicator"
                      aria-hidden="true"
                      transition={NAV_INDICATOR_TRANSITION}
                      className="absolute inset-x-3 top-0 h-[3px] bg-teal-700"
                    />
                  ) : null}
                  <span className="relative inline-flex">
                    <NavIcon icon={item.icon} active={active} size={22} />
                    {item.href === "/announcements" &&
                    unreadAnnouncementCount > 0 ? (
                      <span
                        aria-hidden="true"
                        className="absolute -right-2 -top-1 inline-flex min-w-4 items-center justify-center rounded-sm bg-amber-600 px-1 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-white"
                      >
                        {unreadAnnouncementCount > 9
                          ? "9+"
                          : unreadAnnouncementCount}
                      </span>
                    ) : null}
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