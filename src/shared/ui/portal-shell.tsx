"use client";

import { useEffect, useState, type ReactNode } from "react";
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
  Key,
  Megaphone,
  Package,
  ShieldCheck,
  SignOut,
  SquaresFour,
  Ticket,
  UsersThree,
} from "@phosphor-icons/react/ssr";
import { DEMO_BANNER_TEXT, isDemoMode } from "@/shared/lib/demo";
import { ROLE_LABELS } from "@/shared/lib/format";
import type { NotificationFeedItem } from "@/shared/lib/notifications";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import { Drawer } from "@/shared/ui/drawer";
import { NAV_INDICATOR_TRANSITION } from "@/shared/ui/motion-presets";
import { PageTransition } from "@/shared/ui/motion-provider";
import { logoutAction } from "@/features/auth/actions";
import { EnabledModulesProvider } from "@/features/feature-flags/context";
import {
  DEFAULT_ENABLED_MODULES,
  filterPortalNavItems,
  PORTAL_NAV_ITEMS,
  resolveMobileBottomNav,
  type EnabledModulesMap,
  type PortalNavIconKey,
} from "@/features/feature-flags/helpers";
import {
  NotificationBellButton,
  NotificationPanel,
  useNotificationsCenter,
} from "@/features/notifications/components/notification-center";

function NavIcon({
  icon,
  active,
  size = 20,
}: {
  icon: PortalNavIconKey;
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
    case "password":
      return <Key {...props} />;
  }
}

export interface PortalShellProps {
  employee: ActiveEmployeeSession;
  enabledModules?: EnabledModulesMap;
  unreadNotificationCount: number;
  unreadAnnouncementCount?: number;
  pendingApprovalCount?: number;
  logoutSlot: ReactNode;
  mobileLogoutSlot: ReactNode;
  children: ReactNode;
  initialNotifications?: NotificationFeedItem[];
}

export function PortalShell({
  employee,
  enabledModules = { ...DEFAULT_ENABLED_MODULES },
  unreadNotificationCount,
  unreadAnnouncementCount = 0,
  pendingApprovalCount = 0,
  initialNotifications = [],
  logoutSlot,
  mobileLogoutSlot,
  children,
}: PortalShellProps) {
  const pathname = usePathname();
  const demoActive = isDemoMode();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const notif = useNotificationsCenter(
    unreadNotificationCount,
    initialNotifications,
  );

  useEffect(() => {
    setIsMoreOpen(false);
  }, [pathname]);

  const sidebarItems = filterPortalNavItems(employee.role, enabledModules);
  const mobileNav = resolveMobileBottomNav(employee.role, enabledModules, 4);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const isOverflowRouteActive =
    pathname === "/change-password" ||
    mobileNav.overflowItems.some((item) => isActive(item.href));

  const overflowBadgeCount =
    (mobileNav.overflowItems.some((item) => item.href === "/announcements")
      ? unreadAnnouncementCount
      : 0) +
    (mobileNav.overflowItems.some((item) => item.href === "/approvals")
      ? pendingApprovalCount
      : 0);

  const groups = [
    {
      label: "Operasional",
      items: sidebarItems.filter((item) => item.group === "operasional"),
    },
    {
      label: "HR & Admin",
      items: sidebarItems.filter((item) => item.group === "hr_admin"),
    },
  ].filter((group) => group.items.length > 0);

  const currentTitle =
    PORTAL_NAV_ITEMS.find((item) => isActive(item.href))?.label ?? "SERAK";

  function getItemBadgeCount(href: string): number {
    if (href === "/announcements") {
      return unreadAnnouncementCount;
    }
    if (href === "/approvals") {
      return pendingApprovalCount;
    }
    return 0;
  }

  return (
    <EnabledModulesProvider value={enabledModules}>
      <div className="min-h-screen bg-slate-50">
        <span className="sr-only" role="status" aria-atomic="true">
          {notif.unreadCount} notifikasi belum dibaca
        </span>

        {/* Desktop Sidebar (240px) — Dr. Doom Green (hidden md:flex) */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-teal-700 text-white md:flex">
          <div className="bg-blueprint flex h-16 items-center gap-3 border-b border-white/10 px-5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-white/30 font-heading text-sm font-bold">
              S
            </div>
            <div className="min-w-0">
              <p className="font-heading text-base font-bold leading-none tracking-[0.18em]">
                SERAK
              </p>
              <p className="mt-1 truncate text-[11px] font-semibold uppercase tracking-wider text-teal-200">
                {ROLE_LABELS[employee.role]}
                {employee.isSystemOwner ? " · Owner" : ""}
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
                    const badgeCount = getItemBadgeCount(item.href);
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
                        {badgeCount > 0 ? (
                          <span className="inline-flex min-w-5 items-center justify-center rounded-sm bg-amber-400 px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none tabular-nums text-slate-950">
                            {badgeCount > 99 ? "99+" : badgeCount}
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
        <div className="md:pl-60">
          {demoActive ? (
            <div
              role="region"
              aria-label="Informasi Mode Demo"
              className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 md:px-6 lg:px-8"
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
          <header className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 md:flex lg:px-8">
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
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 md:hidden">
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

          <main className="mx-auto w-full max-w-7xl px-4 py-4 pb-24 sm:px-6 sm:py-6 md:pb-8 lg:px-8">
            <PageTransition routeKey={pathname}>{children}</PageTransition>
            <div
              aria-hidden="true"
              className="h-[env(safe-area-inset-bottom)] md:hidden"
            />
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

        {/* Persistent Mobile Bottom Navigation (< md) */}
        <nav
          aria-label="Navigasi bawah"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <ul className="grid auto-cols-fr grid-flow-col">
            {mobileNav.primaryItems.map((item) => {
              const active = !isMoreOpen && isActive(item.href);
              const badgeCount = getItemBadgeCount(item.href);
              return (
                <li key={item.href} className="min-w-0">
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
                        className="absolute inset-x-2.5 top-0 h-[3px] bg-teal-700"
                      />
                    ) : null}
                    <span className="relative inline-flex">
                      <NavIcon icon={item.icon} active={active} size={22} />
                      {badgeCount > 0 ? (
                        <span
                          aria-hidden="true"
                          className="absolute -right-2 -top-1 inline-flex min-w-4 items-center justify-center rounded-sm bg-amber-600 px-1 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-white"
                        >
                          {badgeCount > 9 ? "9+" : badgeCount}
                        </span>
                      ) : null}
                    </span>
                    <span className="max-w-full truncate">
                      {item.mobileLabel}
                    </span>
                  </Link>
                </li>
              );
            })}

            {/* Slot ke-5: Tombol Lainnya (Drawer Navigasi Penuh) */}
            <li className="min-w-0">
              <button
                type="button"
                aria-expanded={isMoreOpen}
                aria-haspopup="dialog"
                onClick={() => setIsMoreOpen((prev) => !prev)}
                className={[
                  "relative flex min-h-16 w-full cursor-pointer flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700",
                  isMoreOpen || isOverflowRouteActive
                    ? "text-teal-700"
                    : "text-slate-600 hover:text-slate-900",
                ].join(" ")}
              >
                {isMoreOpen || isOverflowRouteActive ? (
                  <m.span
                    layoutId="portal-bottomnav-active-indicator"
                    aria-hidden="true"
                    transition={NAV_INDICATOR_TRANSITION}
                    className="absolute inset-x-2.5 top-0 h-[3px] bg-teal-700"
                  />
                ) : null}
                <span className="relative inline-flex">
                  <SquaresFour
                    size={22}
                    weight={isMoreOpen || isOverflowRouteActive ? "fill" : "regular"}
                    aria-hidden="true"
                    className="shrink-0"
                  />
                  {overflowBadgeCount > 0 ? (
                    <span
                      aria-hidden="true"
                      className="absolute -right-2 -top-1 inline-flex min-w-4 items-center justify-center rounded-sm bg-amber-600 px-1 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-white"
                    >
                      {overflowBadgeCount > 9 ? "9+" : overflowBadgeCount}
                    </span>
                  ) : null}
                </span>
                <span className="max-w-full truncate">Lainnya</span>
              </button>
            </li>
          </ul>
        </nav>

        {/* Drawer Navigasi Penuh Mobile ("Lainnya") */}
        <Drawer
          open={isMoreOpen}
          onClose={() => setIsMoreOpen(false)}
          title="Menu Navigasi"
          subtitle="Akses seluruh modul aktif & pengaturan akun"
          maxWidthClass="max-w-sm"
        >
          <div className="space-y-5 pb-8">
            {/* Ringkasan Profil */}
            <div className="rounded-lg border border-l-[3px] border-slate-200 border-l-teal-700 bg-slate-50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-heading text-sm font-bold text-slate-900">
                  {employee.fullName}
                </p>
                {employee.isSystemOwner ? (
                  <span className="inline-flex items-center gap-1 rounded-sm border border-teal-700 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-900">
                    <ShieldCheck size={12} weight="fill" aria-hidden="true" />
                    <span>Owner Sistem</span>
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-xs text-slate-600">
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {employee.nik}
                </span>{" "}
                · {ROLE_LABELS[employee.role]}
              </p>
            </div>

            {/* Daftar Grup Menu Lengkap */}
            {groups.map((group) => (
              <div key={group.label} className="space-y-1.5">
                <p className="label-micro px-1 text-slate-600">{group.label}</p>
                <ul className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {group.items.map((item) => {
                    const active = isActive(item.href);
                    const badgeCount = getItemBadgeCount(item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setIsMoreOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={[
                            "flex min-h-12 items-center gap-3 px-3.5 py-2.5 text-sm transition-colors",
                            active
                              ? "bg-teal-50 font-semibold text-teal-900"
                              : "font-medium text-slate-800 hover:bg-slate-50",
                          ].join(" ")}
                        >
                          <span
                            className={[
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-md border",
                              active
                                ? "border-teal-700 bg-teal-700 text-white"
                                : "border-slate-200 bg-slate-50 text-teal-700",
                            ].join(" ")}
                          >
                            <NavIcon
                              icon={item.icon}
                              active={active}
                              size={18}
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">
                              {item.label}
                            </span>
                            <span className="block truncate text-xs font-normal text-slate-600">
                              {item.description}
                            </span>
                          </span>
                          {badgeCount > 0 ? (
                            <span className="inline-flex min-w-5 items-center justify-center rounded-sm bg-amber-600 px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none tabular-nums text-white">
                              {badgeCount > 99 ? "99+" : badgeCount}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

            {/* Akun & Keamanan */}
            <div className="space-y-1.5">
              <p className="label-micro px-1 text-slate-600">Akun & Sesi</p>
              <div className="space-y-2.5">
                <Link
                  href="/change-password"
                  onClick={() => setIsMoreOpen(false)}
                  className="flex min-h-12 items-center gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-teal-700">
                    <Key size={18} weight="regular" aria-hidden="true" />
                  </span>
                  <span>Ganti Password</span>
                </Link>

                <form action={logoutAction}>
                  <button
                    type="submit"
                    className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
                  >
                    <SignOut size={18} weight="regular" aria-hidden="true" />
                    <span>
                      {demoActive ? "Ganti Role / Keluar Sesi" : "Keluar Akun"}
                    </span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        </Drawer>
      </div>
    </EnabledModulesProvider>
  );
}
