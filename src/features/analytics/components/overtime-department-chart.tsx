"use client";

import { Clock } from "@phosphor-icons/react/ssr";
import { formatRupiah } from "@/shared/lib/format";
import { Card, CardBody, CardHeader, EmptyState } from "@/shared/ui";
import type { OvertimeAnalyticsSummary } from "@/features/analytics/types";

export function OvertimeDepartmentChart({
  summary,
  periodLabel,
}: {
  summary: OvertimeAnalyticsSummary;
  periodLabel: string;
}) {
  const maxHours = Math.max(
    ...summary.byDepartment.map((d) => d.totalHours),
    1,
  );

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Clock
              size={18}
              weight="regular"
              className="shrink-0 text-teal-700"
              aria-hidden="true"
            />
            <p className="label-micro text-slate-600">
              Grafik 2 · Periode {periodLabel}
            </p>
          </div>
          <h3 className="mt-1 font-heading text-lg font-semibold text-slate-900">
            Jam & Estimasi Biaya Lembur (SPL)
          </h3>
        </div>
        <span className="rounded border border-slate-300 bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-slate-800">
          {summary.totalRequests} SPL
        </span>
      </CardHeader>

      <CardBody className="space-y-4">
        {/* Ringkasan KPI Jam & Estimasi Biaya */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-md border border-l-[3px] border-slate-200 border-l-teal-700 bg-slate-50 px-3.5 py-2.5">
            <p className="label-micro text-slate-600">Total Jam Lembur</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-teal-700">
              {summary.totalHours}
              <span className="ml-1 text-xs font-semibold text-slate-600">
                jam
              </span>
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-600">
              Disetujui {summary.totalApprovedHours}j · Menunggu{" "}
              {summary.totalPendingHours}j
            </p>
          </div>

          <div className="rounded-md border border-l-[3px] border-slate-200 border-l-orange-600 bg-slate-50 px-3.5 py-2.5">
            <p className="label-micro text-slate-600">Total Estimasi Biaya</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
              {formatRupiah(summary.totalEstimatedCostIdr)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-600">
              Final {formatRupiah(summary.totalApprovedCostIdr)}
            </p>
          </div>
        </div>

        {/* Legend segmen batang */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-[2px] border border-[#09291E] bg-[#0E3B2C]"
            />
            <span>Disetujui Final</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-[2px] border border-[#92400E] bg-[#B45309]"
            />
            <span>Menunggu Approval</span>
          </span>
        </div>

        {summary.byDepartment.length === 0 || summary.totalRequests === 0 ? (
          <EmptyState
            icon={<Clock size={36} weight="regular" />}
            title={`Belum ada SPL aktif pada ${periodLabel}`}
            description="Jam lembur yang diajukan dan disetujui per departemen pada periode cut-off ini akan muncul di sini."
          />
        ) : (
          <ul
            aria-label="Perbandingan jam dan estimasi biaya lembur per departemen"
            className="space-y-3"
          >
            {summary.byDepartment.map((dept) => {
              const approvedWidthPct =
                maxHours > 0
                  ? Math.min(100, (dept.approvedHours / maxHours) * 100)
                  : 0;
              const pendingWidthPct =
                maxHours > 0
                  ? Math.min(
                      100 - approvedWidthPct,
                      (dept.pendingHours / maxHours) * 100,
                    )
                  : 0;

              return (
                <li
                  key={dept.departmentId}
                  className="rounded-md border border-slate-200 bg-white p-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                        {dept.departmentCode}
                      </span>
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {dept.departmentName}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-baseline gap-2.5 font-mono tabular-nums">
                      <span className="text-sm font-bold text-teal-700">
                        {dept.totalHours} jam
                      </span>
                      <span className="text-xs font-semibold text-slate-800">
                        {formatRupiah(dept.totalEstimatedCostIdr)}
                      </span>
                    </div>
                  </div>

                  {/* Horizontal segmented bar SVG */}
                  <div className="mt-2">
                    <svg
                      viewBox="0 0 400 14"
                      preserveAspectRatio="none"
                      role="img"
                      aria-label={`${dept.departmentName}: ${dept.approvedHours} jam disetujui, ${dept.pendingHours} jam menunggu approval, estimasi ${formatRupiah(dept.totalEstimatedCostIdr)}`}
                      className="block h-3.5 w-full overflow-hidden rounded-[3px] border border-slate-300 bg-slate-100"
                    >
                      <defs>
                        <pattern
                          id={`spl-pending-hatch-${dept.departmentCode}`}
                          width="6"
                          height="6"
                          patternTransform="rotate(45 0 0)"
                          patternUnits="userSpaceOnUse"
                        >
                          <rect width="6" height="6" fill="#FBF3E6" />
                          <line
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="6"
                            stroke="#B45309"
                            strokeWidth="3"
                          />
                        </pattern>
                      </defs>
                      {approvedWidthPct > 0 ? (
                        <rect
                          x={0}
                          y={0}
                          width={(approvedWidthPct / 100) * 400}
                          height={14}
                          fill="#0E3B2C"
                        />
                      ) : null}
                      {pendingWidthPct > 0 ? (
                        <rect
                          x={(approvedWidthPct / 100) * 400}
                          y={0}
                          width={(pendingWidthPct / 100) * 400}
                          height={14}
                          fill={`url(#spl-pending-hatch-${dept.departmentCode})`}
                          stroke="#B45309"
                          strokeWidth="0.75"
                        />
                      ) : null}
                    </svg>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-slate-600">
                    <span>
                      Disetujui: {dept.approvedHours}j (
                      {formatRupiah(dept.approvedCostIdr)})
                      {dept.pendingHours > 0
                        ? ` · Pending: ${dept.pendingHours}j (${formatRupiah(dept.pendingCostIdr)})`
                        : ""}
                    </span>
                    <span>{dept.requestCount} dok</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
