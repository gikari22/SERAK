import type { ReactNode } from "react";

export interface MetricStripItem {
  label: string;
  value: ReactNode;
  unit?: string;
  tone?: "default" | "primary" | "warning";
}

const TONE_CLASSES: Record<NonNullable<MetricStripItem["tone"]>, string> = {
  default: "text-slate-900",
  primary: "text-teal-700",
  warning: "text-amber-700",
};

/**
 * Strip metrik datar: 2x2 di mobile, satu baris di desktop.
 * Dipisah hairline (tanpa kotak/ikon/shadow per metrik).
 */
export function MetricStrip({
  items,
  className = "",
}: {
  items: readonly MetricStripItem[];
  className?: string;
}) {
  const desktopCols =
    items.length >= 4 ? "md:grid-cols-4" : items.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2";
  return (
    <dl
      className={[
        "grid grid-cols-2 divide-x divide-y divide-slate-200/80 overflow-hidden rounded-lg border border-slate-200/80 bg-white md:divide-y-0",
        desktopCols,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="min-w-0 border-slate-200/80 px-4 py-3.5 [&:nth-child(-n+2)]:border-t-0 [&:nth-child(odd)]:border-l-0 md:border-l md:first:border-l-0"
        >
          <dt className="truncate text-xs font-medium text-slate-600">
            {item.label}
          </dt>
          <dd
            className={[
              "mt-1 font-mono text-2xl font-semibold tabular-nums",
              TONE_CLASSES[item.tone ?? "default"],
            ].join(" ")}
          >
            {item.value}
            {item.unit ? (
              <span className="ml-1.5 text-xs font-medium text-slate-500">
                {item.unit}
              </span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
