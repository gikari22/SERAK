import type { ReactNode } from "react";

export interface DataColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right" | "center";
  className?: string;
  render: (item: T) => ReactNode;
}

export interface ResponsiveDataListProps<T> {
  items: readonly T[];
  keyExtractor: (item: T) => string;
  columns: ReadonlyArray<DataColumn<T>>;
  renderMobileCard: (item: T) => ReactNode;
  emptyState: ReactNode;
}

const ALIGN_CLASS: Record<"left" | "right" | "center", string> = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
};

export function ResponsiveDataList<T>({
  items,
  keyExtractor,
  columns,
  renderMobileCard,
  emptyState,
}: ResponsiveDataListProps<T>) {
  if (items.length === 0) {
    return <>{emptyState}</>;
  }

  return (
    <>
      {/* Mobile stacked cards (< md) */}
      <div className="divide-y divide-slate-200/80 overflow-hidden rounded-lg border border-slate-200/80 bg-white md:hidden">
        {items.map((item) => (
          <div key={keyExtractor(item)}>{renderMobileCard(item)}</div>
        ))}
      </div>

      {/* Desktop responsive table (>= md) */}
      <div className="hidden overflow-x-auto rounded-lg border border-slate-200/80 bg-white md:block">
        <table className="w-full border-collapse text-sm">
          <thead className="border-b border-slate-200/80 bg-slate-50/60 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={[
                    "px-4 py-2.5",
                    ALIGN_CLASS[column.align ?? "left"],
                    column.className ?? "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70">
            {items.map((item) => (
              <tr
                key={keyExtractor(item)}
                className="transition-colors hover:bg-slate-50/70"
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={[
                      "px-4 py-2.5 align-middle tabular-nums text-slate-900",
                      ALIGN_CLASS[column.align ?? "left"],
                      column.className ?? "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {column.render(item)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
