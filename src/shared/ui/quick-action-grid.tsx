import Link from "next/link";
import {
  CalendarBlank,
  CheckSquareOffset,
  GearSix,
  House,
  Key,
  Megaphone,
  Package,
  Ticket,
  UsersThree,
} from "@phosphor-icons/react/ssr";
import type {
  PortalNavIconKey,
  QuickActionItem,
} from "@/features/feature-flags/helpers";

function QuickActionIcon({
  icon,
  size = 22,
}: {
  icon: PortalNavIconKey;
  size?: number;
}) {
  const props = {
    size,
    weight: "regular" as const,
    "aria-hidden": true,
    className: "shrink-0",
  };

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

export interface QuickActionGridProps {
  items: readonly QuickActionItem[];
}

export function QuickActionGrid({ items }: QuickActionGridProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section aria-label="Pintasan aksi cepat">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="label-micro text-slate-700">Akses Cepat Operasional</h2>
        <span className="font-mono text-[11px] tabular-nums text-slate-500">
          {items.length} modul aktif
        </span>
      </div>

      <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3.5">
        {items.map((item) => {
          const hasBadge =
            typeof item.badgeCount === "number" && item.badgeCount > 0;
          const badgeDisplay =
            hasBadge && item.badgeCount! > 99
              ? "99+"
              : String(item.badgeCount ?? 0);

          return (
            <li key={item.id} className="min-w-0">
              <Link
                href={item.href}
                className="group relative flex h-full min-h-24 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white px-2 py-3 text-center transition-all hover:border-teal-700 hover:bg-teal-50/70 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 sm:min-h-20 sm:flex-row sm:items-center sm:justify-start sm:gap-3 sm:px-3.5 sm:py-3 sm:text-left"
              >
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-teal-200 bg-teal-50 text-teal-700 transition-colors group-hover:border-teal-700 group-hover:bg-teal-700 group-hover:text-white">
                  <QuickActionIcon icon={item.icon} size={22} />
                  {hasBadge ? (
                    <span
                      aria-label={item.badgeAriaLabel}
                      className="absolute -right-2 -top-1.5 inline-flex min-w-5 items-center justify-center rounded-sm border border-amber-800 bg-amber-600 px-1 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-white"
                    >
                      {badgeDisplay}
                    </span>
                  ) : null}
                </span>

                <span className="mt-2 min-w-0 max-w-full sm:mt-0 sm:flex-1">
                  <span className="block break-words text-xs font-semibold leading-snug text-slate-900 group-hover:text-teal-900 sm:truncate sm:text-sm">
                    {item.label}
                  </span>
                  <span className="mt-0.5 hidden truncate text-xs text-slate-600 sm:block">
                    {item.subtitle}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
