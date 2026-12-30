"use client";

import { useMemo, useState } from "react";
import {
  CalendarBlank,
  Clock,
  FileText,
  Printer,
} from "@phosphor-icons/react/ssr";
import {
  CONTRACT_TYPE_LABELS,
  type HrCompensationPolicySetting,
} from "@/shared/constants/defaults";
import { formatDateWib, formatRupiah } from "@/shared/lib/format";
import {
  getPayrollCutoffPeriod,
  INDONESIAN_MONTH_NAMES,
} from "@/shared/lib/hr-rules";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ResponsiveDataList,
  Select,
  StatusBadge,
} from "@/shared/ui";
import {
  SplSlipPrintModal,
  type SplSlipRow,
} from "@/features/requests/components/spl-slip-print-modal";
import {
  ATTENDANCE_ISSUE_LABELS,
  LEAVE_SUBTYPE_LABELS,
  PERMIT_CATEGORY_LABELS,
  REQUEST_TYPE_LABELS,
} from "@/features/requests/mock-data";
import type {
  HrRequestItem,
  OvertimePayload,
  RequestActorProfile,
  RequestPayload,
} from "@/features/requests/types";

function isRequestInPeriod(
  payload: RequestPayload,
  startDate: string,
  endDate: string,
): boolean {
  if (payload.kind === "leave") {
    return payload.startDate <= endDate && payload.endDate >= startDate;
  }
  return payload.date >= startDate && payload.date <= endDate;
}

function summarizePersonalNote(payload: RequestPayload): {
  title: string;
  schedule: string;
  reason: string;
} {
  switch (payload.kind) {
    case "leave":
      return {
        title: LEAVE_SUBTYPE_LABELS[payload.leaveSubtype] ?? "Cuti",
        schedule: `${formatDateWib(payload.startDate)} – ${formatDateWib(payload.endDate)} (${payload.durationDays}h)`,
        reason: payload.reason,
      };
    case "permit":
      return {
        title: PERMIT_CATEGORY_LABELS[payload.permitCategory] ?? "Izin",
        schedule: `${formatDateWib(payload.date)} · ${payload.startTime}–${payload.endTime}`,
        reason: payload.reason,
      };
    case "attendance_fix":
      return {
        title: ATTENDANCE_ISSUE_LABELS[payload.issueCategory] ?? "Koreksi Absen",
        schedule: `${formatDateWib(payload.date)} · ${payload.expectedClockIn}–${payload.expectedClockOut}`,
        reason: payload.reason,
      };
    case "overtime":
      return {
        title: `SPL ${payload.mode === "rencana" ? "Rencana" : "Aktual"}`,
        schedule: `${formatDateWib(payload.date)} · ${payload.durationHours} jam`,
        reason: payload.workDescription,
      };
  }
}

export function MonthlyRecapPanel({
  actorProfile,
  requests,
  hrPolicy,
}: {
  actorProfile: RequestActorProfile;
  requests: HrRequestItem[];
  hrPolicy: HrCompensationPolicySetting;
}) {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [printOpen, setPrintOpen] = useState(false);

  const yearOptions = useMemo(() => {
    const base = now.getFullYear();
    return [base - 1, base, base + 1];
  }, [now]);

  const period = useMemo(
    () =>
      getPayrollCutoffPeriod({
        year: selectedYear,
        month: selectedMonth,
        cutoffDay: hrPolicy.payrollCutoffDay,
      }),
    [selectedYear, selectedMonth, hrPolicy.payrollCutoffDay],
  );

  const defaultHourlyRate =
    hrPolicy.byContractType[actorProfile.contractType].overtimeHourlyRate;

  const ownPeriodRequests = useMemo(
    () =>
      requests.filter(
        (item) =>
          item.requesterId === actorProfile.id &&
          isRequestInPeriod(item.payload, period.startDate, period.endDate),
      ),
    [requests, actorProfile.id, period.startDate, period.endDate],
  );

  const splRows = useMemo<SplSlipRow[]>(() => {
    return ownPeriodRequests
      .filter(
        (item): item is HrRequestItem & { payload: OvertimePayload } =>
          item.type === "overtime" && item.payload.kind === "overtime",
      )
      .sort((a, b) => a.payload.date.localeCompare(b.payload.date))
      .map((request) => {
        const payload = request.payload;
        const hourlyRate =
          typeof payload.estimatedHourlyRate === "number"
            ? payload.estimatedHourlyRate
            : defaultHourlyRate;
        const estimatedPay =
          typeof payload.estimatedOvertimePay === "number"
            ? payload.estimatedOvertimePay
            : Math.round(Math.max(0, payload.durationHours) * hourlyRate);
        return {
          request,
          payload,
          hourlyRate,
          estimatedPay,
        };
      });
  }, [ownPeriodRequests, defaultHourlyRate]);

  const splTotals = useMemo(() => {
    let approvedHours = 0;
    let pendingHours = 0;
    let approvedPay = 0;
    let pendingPay = 0;

    for (const row of splRows) {
      if (row.request.status === "approved") {
        approvedHours += row.payload.durationHours;
        approvedPay += row.estimatedPay;
      } else if (
        row.request.status === "waiting_lead" ||
        row.request.status === "pending_hr"
      ) {
        pendingHours += row.payload.durationHours;
        pendingPay += row.estimatedPay;
      }
    }

    return {
      approvedHours: Number(approvedHours.toFixed(2)),
      pendingHours: Number(pendingHours.toFixed(2)),
      approvedPay,
      pendingPay,
    };
  }, [splRows]);

  const personalNotes = useMemo(
    () =>
      ownPeriodRequests.filter(
        (item) =>
          item.type === "leave" ||
          item.type === "permit" ||
          item.type === "attendance_fix",
      ),
    [ownPeriodRequests],
  );

  const personalCounts = useMemo(() => {
    let leave = 0;
    let permit = 0;
    let attendanceFix = 0;
    for (const item of personalNotes) {
      if (item.type === "leave") leave += 1;
      else if (item.type === "permit") permit += 1;
      else if (item.type === "attendance_fix") attendanceFix += 1;
    }
    return { leave, permit, attendanceFix };
  }, [personalNotes]);

  return (
    <div className="space-y-5">
      {/* Selector Periode Cut-Off */}
      <Card>
        <CardBody className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:w-96">
            <div>
              <label
                htmlFor="recap-month"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Bulan Periode
              </label>
              <Select
                id="recap-month"
                value={String(selectedMonth)}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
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
                htmlFor="recap-year"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Tahun
              </label>
              <Select
                id="recap-year"
                value={String(selectedYear)}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 lg:min-w-80">
            <div>
              <p className="label-micro text-slate-600">
                Periode Cut-off · Tutup Buku Tgl {period.cutoffDay}
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                {formatDateWib(period.startDate)} –{" "}
                {formatDateWib(period.endDate)}
              </p>
              <p className="font-mono text-[11px] tabular-nums text-slate-600">
                ({period.startDate} s.d. {period.endDate})
              </p>
            </div>
            <Button onClick={() => setPrintOpen(true)}>
              <Printer size={18} weight="regular" aria-hidden="true" />
              <span>Cetak / PDF Slip SPL (A4)</span>
            </Button>
          </div>
        </CardBody>
      </Card>

      {/* Ringkasan Lembur SPL */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="border-l-[3px] border-l-emerald-700">
          <CardBody>
            <p className="label-micro text-slate-600">SPL Disetujui Final</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-teal-700">
              {splTotals.approvedHours}
              <span className="ml-1.5 text-sm font-semibold text-slate-600">
                jam
              </span>
            </p>
            <p className="mt-1 font-mono text-xs font-semibold tabular-nums text-slate-800">
              Est. {formatRupiah(splTotals.approvedPay)}
            </p>
          </CardBody>
        </Card>

        <Card className="border-l-[3px] border-l-amber-600">
          <CardBody>
            <p className="label-micro text-slate-600">SPL Menunggu Approval</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-800">
              {splTotals.pendingHours}
              <span className="ml-1.5 text-sm font-semibold text-slate-600">
                jam
              </span>
            </p>
            <p className="mt-1 font-mono text-xs font-semibold tabular-nums text-slate-700">
              Est. {formatRupiah(splTotals.pendingPay)}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <p className="label-micro text-slate-600">Tarif Snapshot Kontrak</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
              {formatRupiah(defaultHourlyRate)}
              <span className="ml-1 text-xs font-semibold text-slate-600">
                /jam
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Kontrak {CONTRACT_TYPE_LABELS[actorProfile.contractType]} ·{" "}
              {actorProfile.departmentName}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Daftar Lembur (SPL) */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-semibold text-slate-900">
              Daftar Lembur (SPL) — {period.label}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Estimasi berdasarkan tarif kebijakan internal; nilai final
              mengikuti perhitungan payroll / PP No. 35/2021.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setPrintOpen(true)}
          >
            <Printer size={16} weight="regular" aria-hidden="true" />
            <span>Preview Slip A4</span>
          </Button>
        </CardHeader>
        <CardBody>
          <ResponsiveDataList
            items={splRows}
            keyExtractor={(row) => row.request.id}
            emptyState={
              <EmptyState
                icon={<Clock size={36} weight="regular" />}
                title={`Belum ada lembur (SPL) pada ${period.label}`}
                description={`Pengajuan SPL dengan tanggal antara ${formatDateWib(period.startDate)} dan ${formatDateWib(period.endDate)} akan muncul otomatis di sini.`}
              />
            }
            columns={[
              {
                key: "no",
                header: "No. SPL",
                render: (row) => (
                  <div>
                    <p className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                      {row.request.requestNo}
                    </p>
                    <p className="text-xs text-slate-600">
                      {row.payload.mode === "rencana" ? "Rencana" : "Aktual"}
                    </p>
                  </div>
                ),
              },
              {
                key: "schedule",
                header: "Tanggal & Uraian",
                render: (row) => (
                  <div>
                    <p className="font-mono text-xs font-semibold tabular-nums text-slate-800">
                      {formatDateWib(row.payload.date)} ·{" "}
                      {row.payload.startTime}–{row.payload.endTime}
                    </p>
                    <p className="mt-0.5 text-sm text-slate-700">
                      {row.payload.workDescription}
                    </p>
                  </div>
                ),
              },
              {
                key: "hours",
                header: "Durasi",
                align: "right",
                render: (row) => (
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {row.payload.durationHours} jam
                  </span>
                ),
              },
              {
                key: "rate",
                header: "Tarif / Jam",
                align: "right",
                render: (row) => (
                  <span className="font-mono text-xs tabular-nums text-slate-700">
                    {formatRupiah(row.hourlyRate)}
                  </span>
                ),
              },
              {
                key: "pay",
                header: "Est. Nominal",
                align: "right",
                render: (row) => (
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {row.request.status === "rejected" ||
                    row.request.status === "cancelled" ||
                    row.request.status === "draft"
                      ? "-"
                      : formatRupiah(row.estimatedPay)}
                  </span>
                ),
              },
              {
                key: "status",
                header: "Status",
                align: "right",
                render: (row) => (
                  <StatusBadge domain="approval" status={row.request.status} />
                ),
              },
            ]}
            renderMobileCard={(row) => (
              <div className="rounded-lg border border-l-[3px] border-slate-200 border-l-teal-700 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                    {row.request.requestNo}
                  </span>
                  <StatusBadge domain="approval" status={row.request.status} />
                </div>
                <p className="mt-1.5 font-mono text-xs font-semibold tabular-nums text-slate-800">
                  {formatDateWib(row.payload.date)} · {row.payload.startTime}–
                  {row.payload.endTime} ({row.payload.durationHours} jam)
                </p>
                <p className="mt-1 text-sm text-slate-700">
                  {row.payload.workDescription}
                </p>
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                  <span className="font-mono tabular-nums text-slate-600">
                    Tarif {formatRupiah(row.hourlyRate)}/jam
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {row.request.status === "rejected" ||
                    row.request.status === "cancelled" ||
                    row.request.status === "draft"
                      ? "-"
                      : formatRupiah(row.estimatedPay)}
                  </span>
                </div>
              </div>
            )}
          />
        </CardBody>
      </Card>

      {/* Daftar Keterangan Pribadi (CUTI, IZIN, ABS) */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-semibold text-slate-900">
              Daftar Keterangan Pribadi — {period.label}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Ringkasan pengajuan Cuti (CUTI), Izin (IZIN), dan Koreksi Absen
              (ABS) pada periode tutup buku ini.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono tabular-nums text-slate-800">
              CUTI: {personalCounts.leave}
            </span>
            <span className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono tabular-nums text-slate-800">
              IZIN: {personalCounts.permit}
            </span>
            <span className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono tabular-nums text-slate-800">
              ABS: {personalCounts.attendanceFix}
            </span>
          </div>
        </CardHeader>
        <CardBody>
          <ResponsiveDataList
            items={personalNotes}
            keyExtractor={(item) => item.id}
            emptyState={
              <EmptyState
                icon={<CalendarBlank size={36} weight="regular" />}
                title={`Tidak ada keterangan pribadi pada ${period.label}`}
                description="Belum ada pengajuan CUTI, IZIN, atau Koreksi Absen (ABS) dalam rentang tanggal cut-off ini."
              />
            }
            columns={[
              {
                key: "doc",
                header: "No. Dokumen",
                render: (item) => (
                  <div>
                    <p className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                      {item.requestNo}
                    </p>
                    <p className="text-xs font-semibold text-slate-700">
                      {REQUEST_TYPE_LABELS[item.type]}
                    </p>
                  </div>
                ),
              },
              {
                key: "detail",
                header: "Jadwal & Keterangan",
                render: (item) => {
                  const summary = summarizePersonalNote(item.payload);
                  return (
                    <div>
                      <p className="font-semibold text-slate-900">
                        {summary.title}
                      </p>
                      <p className="font-mono text-xs tabular-nums text-slate-600">
                        {summary.schedule}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {summary.reason}
                      </p>
                    </div>
                  );
                },
              },
              {
                key: "status",
                header: "Status Approval",
                align: "right",
                render: (item) => (
                  <StatusBadge domain="approval" status={item.status} />
                ),
              },
            ]}
            renderMobileCard={(item) => {
              const summary = summarizePersonalNote(item.payload);
              return (
                <div className="rounded-lg border border-l-[3px] border-slate-200 border-l-slate-500 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                      {item.requestNo}
                    </span>
                    <StatusBadge domain="approval" status={item.status} />
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-slate-900">
                    {REQUEST_TYPE_LABELS[item.type]} · {summary.title}
                  </p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-600">
                    {summary.schedule}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {summary.reason}
                  </p>
                </div>
              );
            }}
          />
        </CardBody>
      </Card>

      <SplSlipPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        actorProfile={actorProfile}
        period={period}
        rows={splRows}
        approvedHours={splTotals.approvedHours}
        pendingHours={splTotals.pendingHours}
        approvedPay={splTotals.approvedPay}
        pendingPay={splTotals.pendingPay}
        defaultHourlyRate={defaultHourlyRate}
      />
    </div>
  );
}

export { FileText as MonthlyRecapIcon };
