"use client";

import { useMemo, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CheckSquareOffset,
  House,
  UsersThree,
} from "@phosphor-icons/react/ssr";
import { formatDateWib } from "@/shared/lib/format";
import { INDONESIAN_MONTH_NAMES } from "@/shared/lib/hr-rules";
import { Card, CardBody, Select } from "@/shared/ui";
import { AssetStatusChart } from "@/features/analytics/components/asset-status-chart";
import { CsvExportPanel } from "@/features/analytics/components/csv-export-panel";
import { HrRequestTrendChart } from "@/features/analytics/components/hr-request-trend-chart";
import { OvertimeDepartmentChart } from "@/features/analytics/components/overtime-department-chart";
import { TicketSlaChart } from "@/features/analytics/components/ticket-sla-chart";
import type { DashboardAnalyticsBundle } from "@/features/analytics/types";

export function DashboardAnalyticsSection({
  analytics,
}: {
  analytics: DashboardAnalyticsBundle;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const { scope, selectedPeriod, payrollCutoffDay } = analytics;

  const yearOptions = useMemo(() => {
    const currentYear = new Date().getUTCFullYear();
    const minYear = Math.min(currentYear - 1, selectedPeriod.year - 1);
    const maxYear = Math.max(currentYear + 1, selectedPeriod.year + 1);
    const list: number[] = [];
    for (let y = minYear; y <= maxYear; y += 1) {
      list.push(y);
    }
    return list;
  }, [selectedPeriod.year]);

  function updatePeriodQuery(nextYear: number, nextMonth: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("year", String(nextYear));
    params.set("month", String(nextMonth));
    startTransition(() => {
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    });
  }

  return (
    <section
      aria-labelledby="dashboard-analytics-heading"
      className="space-y-5"
    >
      {/* Header Analitik + Badge Scope + Pemilih Periode Cut-Off */}
      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="label-micro text-teal-800">
                  SERAK v1.2 · Analitik & Ekspor
                </p>
                <span
                  className={[
                    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-semibold",
                    scope.kind === "company"
                      ? "border-teal-700 bg-teal-50 text-teal-900"
                      : "border-orange-500 bg-orange-50 text-orange-900",
                  ].join(" ")}
                >
                  {scope.kind === "company" ? (
                    <House size={14} weight="regular" aria-hidden="true" />
                  ) : (
                    <UsersThree size={14} weight="regular" aria-hidden="true" />
                  )}
                  <span>{scope.badgeLabel}</span>
                </span>
              </div>

              <h2
                id="dashboard-analytics-heading"
                className="mt-1 font-heading text-xl font-bold tracking-tight text-slate-900"
              >
                Visualisasi Analitik Operasional
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                {scope.kind === "company"
                  ? "Agregasi lintas departemen berdasarkan periode tutup buku (cut-off) aktif."
                  : `Menampilkan metrik khusus ${scope.badgeLabel} sesuai hak akses Atasan / Lead.`}
              </p>
            </div>

            {/* Badge info rentang tanggal cut-off aktif */}
            <div className="w-full rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 sm:w-auto">
              <p className="label-micro text-slate-600">
                Cut-Off Tutup Buku Tgl {payrollCutoffDay}
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                {formatDateWib(selectedPeriod.startDate)} –{" "}
                {formatDateWib(selectedPeriod.endDate)}
              </p>
              <p className="font-mono text-[11px] tabular-nums text-slate-600">
                ({selectedPeriod.startDate} s.d. {selectedPeriod.endDate})
              </p>
            </div>
          </div>

          {/* Pemilih Periode Cut-Off (Bulan / Tahun) */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:w-96">
              <div>
                <label
                  htmlFor="analytics-cutoff-month"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Bulan Cut-Off
                </label>
                <Select
                  id="analytics-cutoff-month"
                  value={String(selectedPeriod.month)}
                  disabled={isPending}
                  onChange={(e) =>
                    updatePeriodQuery(
                      selectedPeriod.year,
                      Number(e.target.value),
                    )
                  }
                >
                  {INDONESIAN_MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label
                  htmlFor="analytics-cutoff-year"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-700"
                >
                  Tahun
                </label>
                <Select
                  id="analytics-cutoff-year"
                  value={String(selectedPeriod.year)}
                  disabled={isPending}
                  onChange={(e) =>
                    updatePeriodQuery(
                      Number(e.target.value),
                      selectedPeriod.month,
                    )
                  }
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2 text-xs font-medium text-slate-600"
            >
              <CheckSquareOffset
                size={16}
                weight="regular"
                className="shrink-0 text-teal-700"
                aria-hidden="true"
              />
              <span>
                {isPending
                  ? "Memuat ulang periode analitik..."
                  : `Periode terpilih: ${selectedPeriod.label}`}
              </span>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* 4 Grafik Dr. Doom Green (1 kolom di mobile 360px, 2 kolom di desktop) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <HrRequestTrendChart data={analytics.hrRequestTrend} />

        <OvertimeDepartmentChart
          summary={analytics.overtimeSummary}
          periodLabel={selectedPeriod.label}
        />

        <AssetStatusChart
          composition={analytics.assetComposition}
          periodLabel={selectedPeriod.label}
        />

        <TicketSlaChart
          summary={analytics.ticketSlaSummary}
          periodLabel={selectedPeriod.label}
        />
      </div>

      {/* Panel Ekspor Data CSV (KHUSUS hr_ga & admin) */}
      {scope.canExportCsv ? (
        <CsvExportPanel
          period={selectedPeriod}
          rowCounts={analytics.exportRowCounts}
        />
      ) : null}
    </section>
  );
}
