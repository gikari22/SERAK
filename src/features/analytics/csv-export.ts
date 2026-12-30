import { z } from "zod";
import type {
  AssetLoanPolicySetting,
  HrCompensationPolicySetting,
} from "@/shared/constants/defaults";
import { logAudit } from "@/shared/lib/audit";
import { serializeCsv } from "@/shared/lib/csv";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import {
  getPayrollCutoffPeriod,
  type PayrollCutoffPeriod,
} from "@/shared/lib/hr-rules";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import { calculateLoanFinePreview } from "@/features/assets/mock-data";
import {
  ATTENDANCE_ISSUE_LABELS,
  LEAVE_SUBTYPE_LABELS,
  PERMIT_CATEGORY_LABELS,
} from "@/features/requests/mock-data";
import { getHrCompensationPolicy } from "@/features/requests/queries";
import { getGlobalAssetLoanPolicy } from "@/features/settings/queries";
import {
  computeOvertimeRowMetrics,
  evaluateTicketSlaOutcome,
  isAssetLoanInCutoffPeriod,
  isHrRequestInCutoffPeriod,
  isTicketInCutoffPeriod,
  loadRawAnalyticsDataset,
  resolveDefaultCutoffPeriodInput,
  toWibIsoDate,
  type RawAnalyticsDataset,
} from "@/features/analytics/queries";
import {
  ANALYTICS_EXPORT_DATASETS,
  type AnalyticsExportDataset,
  type AnalyticsHrRequestRow,
} from "@/features/analytics/types";

export const analyticsExportQuerySchema = z.object({
  dataset: z.enum(ANALYTICS_EXPORT_DATASETS, {
    errorMap: () => ({
      message:
        "Dataset ekspor tidak valid. Gunakan: overtime, hr_requests, asset_loans, atau ticket_sla",
    }),
  }),
  year: z.coerce
    .number()
    .int("Tahun periode harus berupa bilangan bulat")
    .min(2000, "Tahun periode minimal 2000")
    .max(2100, "Tahun periode maksimal 2100"),
  month: z.coerce
    .number()
    .int("Bulan periode harus berupa bilangan bulat")
    .min(1, "Bulan periode minimal 1")
    .max(12, "Bulan periode maksimal 12"),
});

export interface AnalyticsCsvExportResult {
  dataset: AnalyticsExportDataset;
  period: PayrollCutoffPeriod;
  fileName: string;
  headers: readonly string[];
  csvContent: string;
  rowCount: number;
}

export const OVERTIME_CSV_HEADERS = [
  "cutoff_period",
  "cutoff_range",
  "request_no",
  "overtime_date",
  "employee_nik",
  "employee_name",
  "department_code",
  "department_name",
  "contract_type",
  "mode",
  "start_time",
  "end_time",
  "duration_hours",
  "hourly_rate_idr",
  "estimated_pay_idr",
  "status",
  "work_description",
] as const;

export const HR_REQUESTS_CSV_HEADERS = [
  "cutoff_period",
  "cutoff_range",
  "request_no",
  "doc_type",
  "category_detail",
  "employee_nik",
  "employee_name",
  "department_code",
  "department_name",
  "start_date",
  "end_date",
  "time_window",
  "duration_days",
  "status",
  "escalated_from_lead",
  "reason",
  "reject_reason",
] as const;

export const ASSET_LOANS_CSV_HEADERS = [
  "cutoff_period",
  "cutoff_range",
  "loan_no",
  "asset_code",
  "asset_name",
  "category_name",
  "borrower_nik",
  "borrower_name",
  "department_code",
  "department_name",
  "date_borrow",
  "date_due",
  "date_return",
  "status",
  "late_days",
  "daily_fine_idr",
  "running_fine_idr",
  "final_fine_idr",
  "notes",
] as const;

export const TICKET_SLA_CSV_HEADERS = [
  "cutoff_period",
  "cutoff_range",
  "ticket_no",
  "created_date_wib",
  "source_department_code",
  "source_department_name",
  "target_department_code",
  "target_department_name",
  "reporter_nik",
  "reporter_name",
  "assignee_nik",
  "assignee_name",
  "category",
  "priority",
  "status",
  "sla_due_at",
  "resolved_at",
  "sla_result",
  "erp_ref_number",
  "title",
] as const;

export function assertAnalyticsCsvExportRole(
  actor: Pick<ActiveEmployeeSession, "role">,
): void {
  if (actor.role !== "hr_ga" && actor.role !== "admin") {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Ekspor CSV analitik global hanya diizinkan untuk HR/GA dan Admin IT",
    );
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function describeHrRequestFields(req: AnalyticsHrRequestRow): {
  docType: "CUTI" | "IZIN" | "ABS";
  categoryDetail: string;
  startDate: string;
  endDate: string;
  timeWindow: string;
  durationDays: number;
  reason: string;
} {
  const payload = req.payload;

  if (req.type === "leave") {
    const subtype = String(payload.leaveSubtype ?? "tahunan");
    const startDate = String(payload.startDate ?? "");
    const endDate = String(payload.endDate ?? startDate);
    const rawDays = Number(payload.durationDays ?? 0);
    return {
      docType: "CUTI",
      categoryDetail:
        LEAVE_SUBTYPE_LABELS[subtype as keyof typeof LEAVE_SUBTYPE_LABELS] ??
        subtype,
      startDate,
      endDate,
      timeWindow: "-",
      durationDays: Number.isFinite(rawDays) ? Math.max(0, rawDays) : 0,
      reason: String(payload.reason ?? ""),
    };
  }

  if (req.type === "permit") {
    const category = String(payload.permitCategory ?? "urusan_pribadi");
    const date = String(payload.date ?? "");
    const startTime = String(payload.startTime ?? "");
    const endTime = String(payload.endTime ?? "");
    return {
      docType: "IZIN",
      categoryDetail:
        PERMIT_CATEGORY_LABELS[
          category as keyof typeof PERMIT_CATEGORY_LABELS
        ] ?? category,
      startDate: date,
      endDate: date,
      timeWindow:
        startTime && endTime ? `${startTime}-${endTime}` : startTime || "-",
      durationDays: 0,
      reason: String(payload.reason ?? ""),
    };
  }

  const issue = String(payload.issueCategory ?? "kendala_mesin_absen");
  const date = String(payload.date ?? "");
  const clockIn = String(payload.expectedClockIn ?? "");
  const clockOut = String(payload.expectedClockOut ?? "");

  return {
    docType: "ABS",
    categoryDetail:
      ATTENDANCE_ISSUE_LABELS[
        issue as keyof typeof ATTENDANCE_ISSUE_LABELS
      ] ?? issue,
    startDate: date,
    endDate: date,
    timeWindow: clockIn && clockOut ? `${clockIn}-${clockOut}` : clockIn || "-",
    durationDays: 0,
    reason: String(payload.reason ?? ""),
  };
}

export function buildAnalyticsCsvExport({
  dataset,
  rawData,
  hrPolicy,
  assetLoanPolicy,
  year,
  month,
  referenceNow = new Date(),
}: {
  dataset: AnalyticsExportDataset;
  rawData: RawAnalyticsDataset;
  hrPolicy: HrCompensationPolicySetting;
  assetLoanPolicy: AssetLoanPolicySetting;
  year: number;
  month: number;
  referenceNow?: Date;
}): AnalyticsCsvExportResult {
  const period = getPayrollCutoffPeriod({
    year,
    month,
    cutoffDay: hrPolicy.payrollCutoffDay,
  });

  const periodCode = `${period.year}-${pad2(period.month)}`;
  const cutoffRange = `${period.startDate} s/d ${period.endDate}`;
  const referenceNowIso = referenceNow.toISOString();
  const referenceDateIso = toWibIsoDate(referenceNow);

  if (dataset === "overtime") {
    const filtered = rawData.hrRequests
      .filter(
        (req) =>
          req.type === "overtime" &&
          req.status !== "draft" &&
          isHrRequestInCutoffPeriod(req, period.startDate, period.endDate),
      )
      .sort((a, b) =>
        String(a.payload.date ?? a.createdAt).localeCompare(
          String(b.payload.date ?? b.createdAt),
        ),
      );

    const rows = filtered.map((req) => {
      const metrics = computeOvertimeRowMetrics(req, hrPolicy);
      const isExcludedPay =
        req.status === "rejected" || req.status === "cancelled";

      return {
        cutoff_period: period.label,
        cutoff_range: cutoffRange,
        request_no: req.requestNo,
        overtime_date: String(req.payload.date ?? ""),
        employee_nik: req.requesterNik,
        employee_name: req.requesterName,
        department_code: req.departmentCode,
        department_name: req.departmentName,
        contract_type: metrics.contractType,
        mode: String(req.payload.mode ?? "aktual"),
        start_time: String(req.payload.startTime ?? ""),
        end_time: String(req.payload.endTime ?? ""),
        duration_hours: metrics.durationHours,
        hourly_rate_idr: metrics.hourlyRate,
        estimated_pay_idr: isExcludedPay ? 0 : metrics.estimatedPayIdr,
        status: req.status,
        work_description: String(req.payload.workDescription ?? ""),
      };
    });

    return {
      dataset,
      period,
      fileName: `serak-overtime-${periodCode}.csv`,
      headers: OVERTIME_CSV_HEADERS,
      csvContent: serializeCsv(OVERTIME_CSV_HEADERS, rows),
      rowCount: rows.length,
    };
  }

  if (dataset === "hr_requests") {
    const filtered = rawData.hrRequests
      .filter(
        (req) =>
          req.type !== "overtime" &&
          req.status !== "draft" &&
          isHrRequestInCutoffPeriod(req, period.startDate, period.endDate),
      )
      .sort((a, b) => a.requestNo.localeCompare(b.requestNo));

    const rows = filtered.map((req) => {
      const desc = describeHrRequestFields(req);
      return {
        cutoff_period: period.label,
        cutoff_range: cutoffRange,
        request_no: req.requestNo,
        doc_type: desc.docType,
        category_detail: desc.categoryDetail,
        employee_nik: req.requesterNik,
        employee_name: req.requesterName,
        department_code: req.departmentCode,
        department_name: req.departmentName,
        start_date: desc.startDate,
        end_date: desc.endDate,
        time_window: desc.timeWindow,
        duration_days: desc.durationDays,
        status: req.status,
        escalated_from_lead: req.escalatedFromLead ? "Ya" : "Tidak",
        reason: desc.reason,
        reject_reason: req.rejectReason ?? "",
      };
    });

    return {
      dataset,
      period,
      fileName: `serak-hr-requests-${periodCode}.csv`,
      headers: HR_REQUESTS_CSV_HEADERS,
      csvContent: serializeCsv(HR_REQUESTS_CSV_HEADERS, rows),
      rowCount: rows.length,
    };
  }

  if (dataset === "asset_loans") {
    const categoryById = new Map(
      rawData.assetCategories.map((cat) => [cat.id, cat]),
    );

    const filtered = rawData.assetLoans
      .filter((loan) =>
        isAssetLoanInCutoffPeriod(
          loan,
          period.startDate,
          period.endDate,
          referenceDateIso,
        ),
      )
      .sort((a, b) => a.dateBorrow.localeCompare(b.dateBorrow));

    const rows = filtered.map((loan) => {
      const category = loan.categoryId
        ? (categoryById.get(loan.categoryId) ?? null)
        : null;
      const livePreview = calculateLoanFinePreview({
        dateDue: loan.dateDue,
        comparisonDate: referenceDateIso,
        policy: assetLoanPolicy,
        category,
      });

      const isActive =
        loan.status === "dipinjam" || loan.status === "terlambat";
      const isReturned = loan.status === "dikembalikan";

      const dailyFineIdr = isReturned
        ? (loan.dailyFineSnapshot ?? livePreview.effectiveDailyFine)
        : livePreview.effectiveDailyFine;
      const lateDays = isReturned
        ? (loan.lateDaysSnapshot ?? 0)
        : isActive
          ? livePreview.lateDays
          : 0;
      const runningFineIdr = isActive ? livePreview.fineAmount : 0;
      const finalFineIdr = isReturned
        ? Math.max(0, Math.round(loan.fineAmountSnapshot ?? 0))
        : 0;

      return {
        cutoff_period: period.label,
        cutoff_range: cutoffRange,
        loan_no: loan.loanNo,
        asset_code: loan.assetCode,
        asset_name: loan.assetName,
        category_name: loan.categoryName,
        borrower_nik: loan.borrowerNik,
        borrower_name: loan.borrowerName,
        department_code: loan.departmentCode,
        department_name: loan.departmentName,
        date_borrow: loan.dateBorrow,
        date_due: loan.dateDue,
        date_return: loan.dateReturn ?? "",
        status: loan.status,
        late_days: lateDays,
        daily_fine_idr: dailyFineIdr,
        running_fine_idr: runningFineIdr,
        final_fine_idr: finalFineIdr,
        notes: loan.notes ?? "",
      };
    });

    return {
      dataset,
      period,
      fileName: `serak-asset-loans-${periodCode}.csv`,
      headers: ASSET_LOANS_CSV_HEADERS,
      csvContent: serializeCsv(ASSET_LOANS_CSV_HEADERS, rows),
      rowCount: rows.length,
    };
  }

  const filteredTickets = rawData.tickets
    .filter((ticket) =>
      isTicketInCutoffPeriod(ticket, period.startDate, period.endDate),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const rows = filteredTickets.map((ticket) => {
    const slaResult = evaluateTicketSlaOutcome(ticket, referenceNowIso);
    return {
      cutoff_period: period.label,
      cutoff_range: cutoffRange,
      ticket_no: ticket.ticketNo,
      created_date_wib: toWibIsoDate(ticket.createdAt),
      source_department_code: ticket.sourceDepartmentCode,
      source_department_name: ticket.sourceDepartmentName,
      target_department_code: ticket.targetDepartmentCode,
      target_department_name: ticket.targetDepartmentName,
      reporter_nik: ticket.reporterNik,
      reporter_name: ticket.reporterName,
      assignee_nik: ticket.assigneeNik ?? "",
      assignee_name: ticket.assigneeName ?? "",
      category: ticket.category,
      priority: ticket.priority,
      status: ticket.status,
      sla_due_at: ticket.slaDueAt,
      resolved_at: ticket.resolvedAt ?? ticket.closedAt ?? "",
      sla_result: slaResult,
      erp_ref_number: ticket.erpRefNumber ?? "",
      title: ticket.title,
    };
  });

  return {
    dataset,
    period,
    fileName: `serak-ticket-sla-${periodCode}.csv`,
    headers: TICKET_SLA_CSV_HEADERS,
    csvContent: serializeCsv(TICKET_SLA_CSV_HEADERS, rows),
    rowCount: rows.length,
  };
}

export async function exportAnalyticsCsv(
  actor: ActiveEmployeeSession,
  rawQuery: {
    dataset?: string | null;
    year?: string | number | null;
    month?: string | number | null;
  },
  referenceNow: Date = new Date(),
): Promise<AnalyticsCsvExportResult> {
  assertAnalyticsCsvExportRole(actor);

  const [hrPolicy, assetLoanPolicy] = await Promise.all([
    getHrCompensationPolicy(),
    getGlobalAssetLoanPolicy(),
  ]);

  const fallback = resolveDefaultCutoffPeriodInput(
    referenceNow,
    hrPolicy.payrollCutoffDay,
  );

  const parsed = analyticsExportQuerySchema.safeParse({
    dataset: rawQuery.dataset ?? "",
    year:
      rawQuery.year !== undefined &&
      rawQuery.year !== null &&
      rawQuery.year !== ""
        ? rawQuery.year
        : fallback.year,
    month:
      rawQuery.month !== undefined &&
      rawQuery.month !== null &&
      rawQuery.month !== ""
        ? rawQuery.month
        : fallback.month,
  });

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Parameter ekspor CSV tidak valid",
    );
  }

  const rawData = await loadRawAnalyticsDataset(actor);

  const result = buildAnalyticsCsvExport({
    dataset: parsed.data.dataset,
    rawData,
    hrPolicy,
    assetLoanPolicy,
    year: parsed.data.year,
    month: parsed.data.month,
    referenceNow,
  });

  await logAudit({
    actorEmployeeId: actor.id,
    actorRole: actor.role,
    action: `CSV_EXPORT_ANALYTICS_${result.dataset.toUpperCase()}`,
    entityType: "analytics_export",
    afterData: {
      dataset: result.dataset,
      year: result.period.year,
      month: result.period.month,
      startDate: result.period.startDate,
      endDate: result.period.endDate,
      rowCount: result.rowCount,
    },
  });

  return result;
}
