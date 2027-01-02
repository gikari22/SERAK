"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle,
  Clock,
  MagnifyingGlass,
  UsersThree,
} from "@phosphor-icons/react/ssr";
import { formatDateTimeWib } from "@/shared/lib/format";
import { Button, Drawer, Input } from "@/shared/ui";
import { ANNOUNCEMENT_CATEGORY_LABELS } from "@/features/announcements/helpers";
import type { AnnouncementReadStats } from "@/features/announcements/types";

export interface ReadReceiptsDrawerProps {
  open: boolean;
  onClose: () => void;
  stats: AnnouncementReadStats | null;
  isLoading: boolean;
  error: string | null;
}

export function ReadReceiptsDrawer({
  open,
  onClose,
  stats,
  isLoading,
  error,
}: ReadReceiptsDrawerProps) {
  const [statusFilter, setStatusFilter] = useState<
    "all" | "unread" | "read"
  >("all");
  const [search, setSearch] = useState("");

  const filteredEntries = useMemo(() => {
    if (!stats) return [];
    const q = search.trim().toLowerCase();
    return stats.entries.filter((entry) => {
      if (statusFilter === "read" && !entry.hasRead) return false;
      if (statusFilter === "unread" && entry.hasRead) return false;
      if (q) {
        const hay = `${entry.fullName} ${entry.nik} ${entry.departmentCode} ${entry.departmentName}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [stats, statusFilter, search]);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Statistik Bukti Baca (Read Receipt)"
      subtitle={stats ? `${stats.title} · ${stats.targetLabel}` : undefined}
      headerMeta={
        stats ? (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-900">
            <UsersThree size={14} weight="regular" aria-hidden="true" />
            <span>{ANNOUNCEMENT_CATEGORY_LABELS[stats.category]}</span>
          </span>
        ) : null
      }
      footer={
        <Button variant="secondary" onClick={onClose}>
          Tutup
        </Button>
      }
    >
      {isLoading ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
          Memuat data bukti baca karyawan...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900"
        >
          {error}
        </div>
      ) : stats ? (
        <div className="space-y-4">
          {/* Ringkasan progres */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="label-micro text-slate-600">
                Progres Konfirmasi Baca
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-teal-700">
                {stats.readCount} / {stats.totalAudience}{" "}
                <span className="text-sm font-semibold text-slate-600">
                  ({stats.percentage}%)
                </span>
              </p>
            </div>
            <div
              className="mt-2.5 h-2.5 w-full overflow-hidden rounded-sm bg-slate-200"
              role="progressbar"
              aria-valuenow={stats.percentage}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Persentase karyawan yang sudah membaca"
            >
              <div
                className="h-full bg-teal-700 transition-all"
                style={{ width: `${stats.percentage}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Audiens aktif: <strong>{stats.targetLabel}</strong> · Belum
              membaca:{" "}
              <span className="font-mono font-semibold tabular-nums text-amber-800">
                {Math.max(0, stats.totalAudience - stats.readCount)}
              </span>{" "}
              karyawan.
            </p>
          </div>

          {/* Filter & Pencarian */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "all", label: `Semua (${stats.totalAudience})` },
                  {
                    id: "unread",
                    label: `Belum Baca (${Math.max(0, stats.totalAudience - stats.readCount)})`,
                  },
                  { id: "read", label: `Sudah Baca (${stats.readCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={[
                    "min-h-11 cursor-pointer rounded-md border px-3 text-xs font-semibold transition-colors",
                    statusFilter === tab.id
                      ? "border-teal-700 bg-teal-700 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-teal-50",
                  ].join(" ")}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <label htmlFor="read-receipt-search" className="sr-only">
                Cari nama atau NIK karyawan
              </label>
              <MagnifyingGlass
                size={18}
                weight="regular"
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="read-receipt-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, NIK, atau kode divisi..."
                className="pl-10"
              />
            </div>
          </div>

          {/* Daftar Karyawan */}
          {filteredEntries.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
              Tidak ada data karyawan yang sesuai filter.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
              {filteredEntries.map((entry) => (
                <li
                  key={entry.employeeId}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {entry.fullName}
                    </p>
                    <p className="text-xs text-slate-600">
                      <span className="font-mono tabular-nums">
                        {entry.nik}
                      </span>{" "}
                      · {entry.departmentCode}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    {entry.hasRead ? (
                      <div className="space-y-0.5">
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                          <CheckCircle
                            size={14}
                            weight="fill"
                            aria-hidden="true"
                          />
                          <span>Sudah Baca</span>
                        </span>
                        <p className="font-mono text-[11px] tabular-nums text-slate-500">
                          {formatDateTimeWib(entry.readAt)}
                        </p>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                        <Clock size={14} weight="regular" aria-hidden="true" />
                        <span>Belum Baca</span>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </Drawer>
  );
}
