"use client";

import type { ReactNode } from "react";
import {
  CalendarBlank,
  Clock,
  DownloadSimple,
  FileCsv,
  Package,
  Ticket,
} from "@phosphor-icons/react/ssr";
import { formatDateWib } from "@/shared/lib/format";
import type { PayrollCutoffPeriod } from "@/shared/lib/hr-rules";
import { Card, CardBody, CardHeader } from "@/shared/ui";
import type {
  AnalyticsExportDataset,
  ExportDatasetRowCounts,
} from "@/features/analytics/types";

interface ExportButtonItem {
  dataset: AnalyticsExportDataset;
  title: string;
  description: string;
  icon: ReactNode;
}

const EXPORT_ITEMS: readonly ExportButtonItem[] = [
  {
    dataset: "overtime",
    title: "Rekap Lembur (SPL)",
    description: "Durasi jam, tarif snapshot kontrak, & estimasi upah lembur",
    icon: (
      <Clock
        size={20}
        weight="regular"
        className="shrink-0 text-teal-700"
        aria-hidden="true"
      />
    ),
  },
  {
    dataset: "hr_requests",
    title: "Rekap Cuti, Izin & Absensi",
    description: "Seluruh dokumen CUTI, IZIN, dan Koreksi Absen (ABS)",
    icon: (
      <CalendarBlank
        size={20}
        weight="regular"
        className="shrink-0 text-teal-700"
        aria-hidden="true"
      />
    ),
  },
  {
    dataset: "asset_loans",
    title: "Pinjaman & Denda Aset",
    description: "Status serah terima, hari terlambat, denda berjalan & final",
    icon: (
      <Package
        size={20}
        weight="regular"
        className="shrink-0 text-teal-700"
        aria-hidden="true"
      />
    ),
  },
  {
    dataset: "ticket_sla",
    title: "Laporan SLA Tiket Divisi",
    description: "Evaluasi On-Time vs Breach, prioritas, & referensi ERP",
    icon: (
      <Ticket
        size={20}
        weight="regular"
        className="shrink-0 text-teal-700"
        aria-hidden="true"
      />
    ),
  },
];

export function CsvExportPanel({
  period,
  rowCounts,
}: {
  period: PayrollCutoffPeriod;
  rowCounts: ExportDatasetRowCounts;
}) {
  return (
    <Card className="border-l-[3px] border-l-teal-700">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <FileCsv
            size={22}
            weight="regular"
            className="mt-0.5 shrink-0 text-teal-700"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="label-micro text-teal-800">
              Khusus HR/GA & Admin IT · ERP-Ready
            </p>
            <h3 className="mt-0.5 font-heading text-lg font-semibold text-slate-900">
              Ekspor Data CSV — {period.label}
            </h3>
            <p className="mt-0.5 text-sm text-slate-600">
              Rentang cut-off{" "}
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-800">
                {formatDateWib(period.startDate)} –{" "}
                {formatDateWib(period.endDate)}
              </span>
              . Dilengkapi sanitasi anti-CSV-formula-injection dan tercatat di
              audit log.
            </p>
          </div>
        </div>
      </CardHeader>

      <CardBody>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {EXPORT_ITEMS.map((item) => {
            const href = `/api/analytics/export?dataset=${item.dataset}&year=${period.year}&month=${period.month}`;
            const count = rowCounts[item.dataset];

            return (
              <a
                key={item.dataset}
                href={href}
                className="group flex min-h-14 items-center justify-between gap-3 rounded-lg border border-slate-400 bg-white px-4 py-3 text-left transition-colors hover:border-teal-700 hover:bg-teal-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 rounded-md border border-slate-200 bg-slate-50 p-2 group-hover:border-teal-200 group-hover:bg-white">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </span>
                      <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                        {count} baris
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {item.description}
                    </p>
                  </div>
                </div>

                <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-teal-700 bg-teal-700 px-2.5 py-1.5 font-mono text-xs font-semibold text-white transition-colors group-hover:bg-teal-800">
                  <DownloadSimple
                    size={15}
                    weight="regular"
                    aria-hidden="true"
                  />
                  <span>CSV</span>
                </span>
              </a>
            );
          })}
        </div>
      </CardBody>
    </Card>
  );
}
