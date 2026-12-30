"use client";

import {
  CheckCircle,
  ShieldWarning,
  Ticket,
  Timer,
} from "@phosphor-icons/react/ssr";
import { Card, CardBody, CardHeader, EmptyState } from "@/shared/ui";
import type { TicketSlaAnalyticsSummary } from "@/features/analytics/types";

export function TicketSlaChart({
  summary,
  periodLabel,
}: {
  summary: TicketSlaAnalyticsSummary;
  periodLabel: string;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Ticket
              size={18}
              weight="regular"
              className="shrink-0 text-teal-700"
              aria-hidden="true"
            />
            <p className="label-micro text-slate-600">
              Grafik 4 · Periode {periodLabel}
            </p>
          </div>
          <h3 className="mt-1 font-heading text-lg font-semibold text-slate-900">
            SLA Tiket per Divisi Tujuan
          </h3>
        </div>

        <span
          className={[
            "inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-xs font-bold tabular-nums",
            summary.totalTickets === 0
              ? "border-slate-300 bg-slate-100 text-slate-700"
              : summary.overallOnTimeRatePercent >= 80
                ? "border-emerald-400 bg-emerald-100 text-emerald-900"
                : summary.overallOnTimeRatePercent >= 60
                  ? "border-amber-500 bg-amber-100 text-amber-900"
                  : "border-red-500 bg-red-100 text-red-900",
          ].join(" ")}
        >
          <Timer size={14} weight="regular" aria-hidden="true" />
          <span>{summary.overallOnTimeRatePercent}% Dalam SLA</span>
        </span>
      </CardHeader>

      <CardBody className="space-y-4">
        {/* Ringkasan keseluruhan */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="label-micro text-slate-600">Total Tiket</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
              {summary.totalTickets}
            </p>
          </div>
          <div className="rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2">
            <p className="label-micro text-emerald-900">On-Time</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-800">
              {summary.totalOnTime}
            </p>
          </div>
          <div
            className={[
              "rounded-md border px-3 py-2",
              summary.totalBreach > 0
                ? "border-red-200 bg-red-50/70"
                : "border-slate-200 bg-slate-50",
            ].join(" ")}
          >
            <p className="label-micro text-slate-700">Lewat SLA</p>
            <p
              className={[
                "mt-1 font-mono text-lg font-bold tabular-nums",
                summary.totalBreach > 0 ? "text-red-800" : "text-slate-900",
              ].join(" ")}
            >
              {summary.totalBreach}
            </p>
          </div>
        </div>

        {/* Legend visual */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-[2px] border border-[#166534] bg-[#15803D]"
            />
            <span>On-Time (Dalam SLA)</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-[2px] border border-[#991B1B] bg-[#B91C1C]"
            />
            <span>Breach (Lewat SLA)</span>
          </span>
        </div>

        {summary.byTargetDepartment.length === 0 ||
        summary.totalTickets === 0 ? (
          <EmptyState
            icon={<Ticket size={36} weight="regular" />}
            title={`Belum ada tiket divisi pada ${periodLabel}`}
            description="Perbandingan pemenuhan SLA On-Time vs Breach per divisi tujuan akan tampil di sini."
          />
        ) : (
          <ul
            aria-label="Performa SLA tiket per divisi tujuan"
            className="space-y-3"
          >
            {summary.byTargetDepartment.map((dept) => {
              const hasTickets = dept.totalCount > 0;
              const onTimeWidth = hasTickets
                ? (dept.onTimeCount / dept.totalCount) * 400
                : 0;
              const breachWidth = hasTickets ? 400 - onTimeWidth : 0;

              return (
                <li
                  key={dept.departmentId}
                  className="rounded-md border border-slate-200 bg-white p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                        {dept.departmentCode}
                      </span>
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {dept.departmentName}
                      </span>
                    </div>

                    <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-slate-900">
                      {hasTickets
                        ? `${dept.onTimeRatePercent}% On-Time`
                        : "0 tiket"}
                    </span>
                  </div>

                  {/* Horizontal Stacked Progress SVG */}
                  <div className="mt-2">
                    <svg
                      viewBox="0 0 400 14"
                      preserveAspectRatio="none"
                      role="img"
                      aria-label={`Divisi ${dept.departmentName}: ${dept.onTimeCount} On-Time (${dept.onTimeRatePercent}%), ${dept.breachCount} Breach (${dept.breachRatePercent}%)`}
                      className="block h-3.5 w-full overflow-hidden rounded-[3px] border border-slate-300 bg-slate-100"
                    >
                      <defs>
                        <pattern
                          id={`sla-breach-stripe-${dept.departmentCode}`}
                          width="6"
                          height="6"
                          patternTransform="rotate(45 0 0)"
                          patternUnits="userSpaceOnUse"
                        >
                          <rect width="6" height="6" fill="#B91C1C" />
                          <line
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="6"
                            stroke="#7F1D1D"
                            strokeWidth="2.5"
                          />
                        </pattern>
                      </defs>

                      {onTimeWidth > 0 ? (
                        <rect
                          x={0}
                          y={0}
                          width={onTimeWidth}
                          height={14}
                          fill="#15803D"
                        />
                      ) : null}

                      {breachWidth > 0 ? (
                        <rect
                          x={onTimeWidth}
                          y={0}
                          width={breachWidth}
                          height={14}
                          fill={`url(#sla-breach-stripe-${dept.departmentCode})`}
                        />
                      ) : null}
                    </svg>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                        <CheckCircle
                          size={14}
                          weight="regular"
                          aria-hidden="true"
                        />
                        <span>{dept.onTimeCount} On-Time</span>
                      </span>
                      <span
                        className={[
                          "inline-flex items-center gap-1 font-semibold",
                          dept.breachCount > 0
                            ? "text-red-800"
                            : "text-slate-600",
                        ].join(" ")}
                      >
                        <ShieldWarning
                          size={14}
                          weight="regular"
                          aria-hidden="true"
                        />
                        <span>{dept.breachCount} Breach</span>
                      </span>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-slate-600">
                      Total {dept.totalCount} tiket
                    </span>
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
