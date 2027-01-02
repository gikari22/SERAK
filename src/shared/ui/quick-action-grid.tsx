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
      <div className="overflow-hidden rounded-lg border border-slate-200/80 bg-white">
        <ul className="-ml-px -mt-px grid grid-cols-3 sm:grid-cols-4">
          {items.map((item) => {
            const hasBadge =
              typeof item.badgeCount === "number" && item.badgeCount > 0;
            const badgeDisplay =
              hasBadge && item.badgeCount! > 99
                ? "99+"
                : String(item.badgeCount ?? 0);

            return (
              <li
                key={item.id}
                className="min-w-0 border-l border-t border-slate-200/80 bg-white"
              >
                <Link
                  href={item.href}
                  className="group relative flex h-full min-h-[4.25rem] flex-col items-center justify-center gap-1.5 px-2 py-2.5 text-center text-slate-700 transition-colors hover:bg-slate-50/80 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700 sm:min-h-14 sm:flex-row sm:justify-start sm:gap-2.5 sm:px-3.5 sm:text-left"
                >
                  <span className="relative flex shrink-0 items-center justify-center text-slate-500 transition-colors group-hover:text-teal-700">
                    <QuickActionIcon icon={item.icon} size={20} />
                    {hasBadge ? (
                      <span
                        aria-label={item.badgeAriaLabel}
                        className="absolute -right-3 -top-2 inline-flex min-w-4 items-center justify-center rounded-sm bg-amber-600 px-1 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums text-white"
                      >
                        {badgeDisplay}
                      </span>
                    ) : null}
                  </span>
                  <span className="block min-w-0 max-w-full break-words text-xs font-medium leading-tight sm:truncate sm:text-sm">
                    {item.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}