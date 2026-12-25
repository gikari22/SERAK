"use client";

import { useMemo, useState } from "react";
import { CalendarBlank } from "@phosphor-icons/react/ssr";
import { formatDateWib } from "@/shared/lib/format";
import { Card, CardBody, CardHeader, StatusBadge } from "@/shared/ui";
import { MOCK_TEAM_LEAVE_CALENDAR } from "@/features/requests/mock-data";

const MONTHS = [
  { key: "2026-12", label: "Desember 2026", year: 2026, monthIndex: 11, days: 31 },
  { key: "2027-01", label: "Januari 2027", year: 2027, monthIndex: 0, days: 31 },
] as const;

const DAY_HEADERS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

const STATUS_BORDER: Record<string, string> = {
  approved: "border-l-emerald-700",
  pending_hr: "border-l-sky-600",
  waiting_lead: "border-l-amber-600",
};

export function TeamCalendarPanel() {
  const [monthKey, setMonthKey] = useState<string>("2026-12");

  const activeMonth =
    MONTHS.find((item) => item.key === monthKey) ?? MONTHS[0];

  const leavesByDay = useMemo(() => {
    const map = new Map<number, typeof MOCK_TEAM_LEAVE_CALENDAR[number][]>();
    for (let day = 1; day <= activeMonth.days; day += 1) {
      const dateIso = `${activeMonth.key}-${String(day).padStart(2, "0")}`;
      const matched = MOCK_TEAM_LEAVE_CALENDAR.filter(
        (entry) => entry.startDate <= dateIso && entry.endDate >= dateIso,
      );
      if (matched.length > 0) {
        map.set(day, matched);
      }
    }
    return map;
  }, [activeMonth]);

  const monthLeaves = useMemo(() => {
    const monthStart = `${activeMonth.key}-01`;
    const monthEnd = `${activeMonth.key}-${String(activeMonth.days).padStart(2, "0")}`;
    return MOCK_TEAM_LEAVE_CALENDAR.filter(
      (entry) => entry.startDate <= monthEnd && entry.endDate >= monthStart,
    );
  }, [activeMonth]);

  // Konversi JS Sunday=0..Saturday=6 ke Senin=0..Minggu=6
  const firstDayOffset = useMemo(() => {
    const jsDay = new Date(
      Date.UTC(activeMonth.year, activeMonth.monthIndex, 1),
    ).getUTCDay();
    return (jsDay + 6) % 7;
  }, [activeMonth]);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      {/* Grid Kalender Bulanan */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarBlank
              size={18}
              weight="regular"
              aria-hidden="true"
              className="text-teal-700"
            />
            <h2 className="font-heading text-base font-semibold text-slate-900">
              Jadwal Cuti Departemen
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {MONTHS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMonthKey(m.key)}
                className={[
                  "min-h-11 cursor-pointer rounded-md border px-3 text-xs font-semibold transition-colors",
                  monthKey === m.key
                    ? "border-teal-700 bg-teal-700 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-teal-50",
                ].join(" ")}
              >
                {m.label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardBody>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-600">
            {DAY_HEADERS.map((label) => (
              <div key={label} className="py-1.5">
                {label}
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {Array.from({ length: firstDayOffset }).map((_, idx) => (
              <div
                key={`empty-${idx}`}
                className="min-h-12 rounded-sm bg-slate-50"
              />
            ))}
            {Array.from({ length: activeMonth.days }).map((_, idx) => {
              const day = idx + 1;
              const entries = leavesByDay.get(day) ?? [];
              const hasApproved = entries.some((e) => e.status === "approved");
              const dateIso = `${activeMonth.key}-${String(day).padStart(2, "0")}`;
              const isToday = dateIso === "2026-12-25";

              return (
                <div
                  key={day}
                  className={[
                    "flex min-h-12 flex-col justify-between rounded-sm border p-1.5 text-left",
                    isToday
                      ? "border-teal-700 bg-teal-50"
                      : entries.length > 0
                        ? hasApproved
                          ? "border-emerald-300 bg-emerald-50"
                          : "border-amber-300 bg-amber-50"
                        : "border-slate-200 bg-white",
                  ].join(" ")}
                >
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${isToday ? "text-teal-700" : "text-slate-800"}`}
                  >
                    {day}
                  </span>
                  {entries.length > 0 ? (
                    <span className="truncate rounded-xs bg-white/90 px-1 font-mono text-[10px] font-semibold tabular-nums text-slate-800">
                      {entries.length} org
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-200 pt-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-xs border border-teal-700 bg-teal-50" />
              Hari ini (25 Des 2026)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-xs border border-emerald-400 bg-emerald-50" />
              Cuti Disetujui
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-xs border border-amber-400 bg-amber-50" />
              Menunggu Persetujuan
            </span>
          </div>
        </CardBody>
      </Card>

      {/* Daftar Kronologis Cuti Tim */}
      <Card className="self-start">
        <CardHeader>
          <h2 className="font-heading text-base font-semibold text-slate-900">
            Daftar Cuti — {activeMonth.label}
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Membantu koordinasi shift agar operasional gudang tidak bentrok.
          </p>
        </CardHeader>
        <CardBody>
          {monthLeaves.length === 0 ? (
            <p className="text-sm text-slate-600">
              Belum ada jadwal cuti rekan tim pada bulan ini.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {monthLeaves.map((entry) => (
                <li
                  key={entry.id}
                  className={`rounded-md border border-l-[3px] border-slate-200 bg-slate-50 p-3 ${STATUS_BORDER[entry.status] ?? "border-l-slate-400"}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {entry.employeeName}
                      </p>
                      <p className="text-xs text-slate-600">
                        <span className="font-mono tabular-nums">
                          {entry.employeeNik}
                        </span>{" "}
                        · {entry.jobTitle}
                      </p>
                    </div>
                    <StatusBadge domain="approval" status={entry.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-xs text-slate-700">
                    <span>{entry.leaveSubtype}</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatDateWib(entry.startDate)} –{" "}
                      {formatDateWib(entry.endDate)} ({entry.durationDays}h)
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
