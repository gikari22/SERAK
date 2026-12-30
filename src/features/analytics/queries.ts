import { asc, desc, eq, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, type DbOrTx } from "@/db";
import {
  assetCategories,
  assetLoans,
  assets,
  departments,
  employees,
  requests,
  tickets,
} from "@/db/schema";
import type {
  AssetLoanPolicySetting,
  EmploymentContractType,
  HrCompensationPolicySetting,
} from "@/shared/constants/defaults";
import { getDemoAnalyticsDataset, isDemoMode } from "@/shared/lib/demo";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import {
  getPayrollCutoffPeriod,
  INDONESIAN_MONTH_NAMES,
  type PayrollCutoffPeriod,
} from "@/shared/lib/hr-rules";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import { calculateLoanFinePreview } from "@/features/assets/mock-data";
import type { AssetCategoryRecord } from "@/features/assets/types";
import { getHrCompensationPolicy } from "@/features/requests/queries";
import { getGlobalAssetLoanPolicy } from "@/features/settings/queries";
import type {
  AnalyticsAssetLoanRow,
  AnalyticsAssetRow,
  AnalyticsDepartmentRow,
  AnalyticsHrRequestRow,
  AnalyticsPeriodInput,
  AnalyticsScopeInfo,
  AnalyticsTicketRow,
  AssetStatusComposition,
  DashboardAnalyticsBundle,
  DepartmentOvertimePoint,
  DepartmentTicketSlaPoint,
  ExportDatasetRowCounts,
  HrRequestTrendPoint,
  OvertimeAnalyticsSummary,
  TicketSlaAnalyticsSummary,
} from "@/features/analytics/types";

const SHORT_MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export function toWibIsoDate(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return typeof input === "string" ? input.slice(0, 10) : "1970-01-01";
  }
  const wibDate = new Date(date.getTime() + WIB_OFFSET_MS);
  const year = wibDate.getUTCFullYear();
  const month = String(wibDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(wibDate.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function resolveDefaultCutoffPeriodInput(
  referenceNow: Date = new Date(),
  cutoffDay: number = 30,
): AnalyticsPeriodInput {
  const wibIso = toWibIsoDate(referenceNow);
  const [year, month] = wibIso.split("-").map(Number);
  const currentPeriod = getPayrollCutoffPeriod({
    year: year!,
    month: month!,
    cutoffDay,
  });

  if (wibIso > currentPeriod.endDate) {
    return month === 12
      ? { year: year! + 1, month: 1 }
      : { year: year!, month: month! + 1 };
  }

  return { year: year!, month: month! };
}

export function parseAnalyticsPeriodParams(
  params: { year?: string | number | null; month?: string | number | null },
  fallback: AnalyticsPeriodInput,
): AnalyticsPeriodInput {
  const rawYear =
    params.year !== undefined && params.year !== null && params.year !== ""
      ? Number(params.year)
      : fallback.year;
  const rawMonth =
    params.month !== undefined && params.month !== null && params.month !== ""
      ? Number(params.month)
      : fallback.month;

  const year =
    Number.isInteger(rawYear) && rawYear >= 2000 && rawYear <= 2100
      ? rawYear
      : fallback.year;
  const month =
    Number.isInteger(rawMonth) && rawMonth >= 1 && rawMonth <= 12
      ? rawMonth
      : fallback.month;

  return { year, month };
}

export function validateStrictPeriodInput(input: {
  year: number;
  month: number;
}): AnalyticsPeriodInput {
  if (!Number.isInteger(input.year) || input.year < 2000 || input.year > 2100) {
    throw new ValidationError("Parameter tahun periode cut-off tidak valid");
  }
  if (!Number.isInteger(input.month) || input.month < 1 || input.month > 12) {
    throw new ValidationError("Parameter bulan periode cut-off tidak valid");
  }
  return { year: input.year, month: input.month };
}

export function assertAnalyticsAccess(
  actor: Pick<ActiveEmployeeSession, "role">,
): void {
  if (actor.role === "employee") {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Karyawan tidak memiliki akses ke panel analitik operasional",
    );
  }
}

export function resolveAnalyticsScope(
  actor: Pick<ActiveEmployeeSession, "role" | "departmentId">,
  departmentList: readonly AnalyticsDepartmentRow[],
): AnalyticsScopeInfo {
  assertAnalyticsAccess(actor);

  if (actor.role === "hr_ga" || actor.role === "admin") {
    return {
      kind: "company",
      badgeLabel: "Perusahaan",
      departmentId: null,
      departmentCode: null,
      departmentName: null,
      canExportCsv: true,
    };
  }

  const ownDept =
    departmentList.find((d) => d.id === actor.departmentId) ?? null;
  const deptName = ownDept?.name ?? "Departemen Sendiri";

  return {
    kind: "department",
    badgeLabel: `Departemen ${deptName}`,
    departmentId: actor.departmentId,
    departmentCode: ownDept?.code ?? null,
    departmentName: deptName,
    canExportCsv: false,
  };
}

export function getTrailingCutoffPeriods({
  year,
  month,
  cutoffDay,
  count = 6,
}: {
  year: number;
  month: number;
  cutoffDay: number;
  count?: number;
}): PayrollCutoffPeriod[] {
  const periods: PayrollCutoffPeriod[] = [];
  const baseTotalMonths = year * 12 + (month - 1);

  for (let offset = -(count - 1); offset <= 0; offset += 1) {
    const targetTotal = baseTotalMonths + offset;
    const targetYear = Math.floor(targetTotal / 12);
    const targetMonth = (targetTotal % 12) + 1;
    periods.push(
      getPayrollCutoffPeriod({
        year: targetYear,
        month: targetMonth,
        cutoffDay,
      }),
    );
  }

  return periods;
}

export function isHrRequestInCutoffPeriod(
  row: Pick<
    AnalyticsHrRequestRow,
    "type" | "payload" | "submittedAt" | "createdAt"
  >,
  startDate: string,
  endDate: string,
): boolean {
  const payload = row.payload;
  if (
    row.type === "leave" &&
    typeof payload.startDate === "string" &&
    typeof payload.endDate === "string"
  ) {
    return payload.startDate <= endDate && payload.endDate >= startDate;
  }

  if (typeof payload.date === "string" && payload.date.length >= 10) {
    const dateIso = payload.date.slice(0, 10);
    return dateIso >= startDate && dateIso <= endDate;
  }

  const fallbackIso = toWibIsoDate(row.submittedAt ?? row.createdAt);
  return fallbackIso >= startDate && fallbackIso <= endDate;
}

export function computeOvertimeRowMetrics(
  row: Pick<AnalyticsHrRequestRow, "payload" | "requesterContractType">,
  hrPolicy: HrCompensationPolicySetting,
): {
  durationHours: number;
  contractType: EmploymentContractType;
  hourlyRate: number;
  estimatedPayIdr: number;
} {
  const rawHours = Number(row.payload.durationHours ?? 0);
  const durationHours = Number.isFinite(rawHours) ? Math.max(0, rawHours) : 0;

  const snapshotContract = row.payload.contractTypeSnapshot;
  const contractType: EmploymentContractType =
    snapshotContract === "harian_lepas" ||
    snapshotContract === "pkwt" ||
    snapshotContract === "pkwtt"
      ? snapshotContract
      : row.requesterContractType;

  const defaultRate =
    hrPolicy.byContractType[contractType]?.overtimeHourlyRate ??
    hrPolicy.byContractType.pkwt.overtimeHourlyRate;

  const hourlyRate =
    typeof row.payload.estimatedHourlyRate === "number" &&
    Number.isFinite(row.payload.estimatedHourlyRate)
      ? Math.max(0, row.payload.estimatedHourlyRate)
      : defaultRate;

  const estimatedPayIdr =
    typeof row.payload.estimatedOvertimePay === "number" &&
    Number.isFinite(row.payload.estimatedOvertimePay)
      ? Math.max(0, Math.round(row.payload.estimatedOvertimePay))
      : Math.round(durationHours * hourlyRate);

  return {
    durationHours,
    contractType,
    hourlyRate,
    estimatedPayIdr,
  };
}

export function isAssetLoanInCutoffPeriod(
  loan: Pick<AnalyticsAssetLoanRow, "status" | "dateBorrow" | "dateReturn">,
  startDate: string,
  endDate: string,
  referenceDateIso: string,
): boolean {
  if (loan.status === "draft") {
    return false;
  }

  const effectiveEnd =
    loan.status === "dipinjam" || loan.status === "terlambat"
      ? referenceDateIso >= loan.dateBorrow
        ? referenceDateIso
        : loan.dateBorrow
      : (loan.dateReturn ?? loan.dateBorrow);

  return loan.dateBorrow <= endDate && effectiveEnd >= startDate;
}

export function isTicketInCutoffPeriod(
  ticket: Pick<AnalyticsTicketRow, "createdAt">,
  startDate: string,
  endDate: string,
): boolean {
  const createdDateIso = toWibIsoDate(ticket.createdAt);
  return createdDateIso >= startDate && createdDateIso <= endDate;
}

export function evaluateTicketSlaOutcome(
  ticket: Pick<
    AnalyticsTicketRow,
    "status" | "slaDueAt" | "resolvedAt" | "closedAt" | "updatedAt"
  >,
  referenceNowIso: string,
): "On-Time" | "Breach" {
  const dueMs = Date.parse(ticket.slaDueAt);
  const isCompleted =
    ticket.status === "resolved" || ticket.status === "closed";
  const compareIso = isCompleted
    ? (ticket.resolvedAt ?? ticket.closedAt ?? ticket.updatedAt)
    : referenceNowIso;
  const compareMs = Date.parse(compareIso);

  if (Number.isNaN(dueMs) || Number.isNaN(compareMs)) {
    return "On-Time";
  }

  return compareMs > dueMs ? "Breach" : "On-Time";
}

/**
 * 1. Agregasi Tren Pengajuan HR (6 periode cut-off terakhir)
 */
export function aggregateHrRequestTrend({
  requests,
  periods,
  scopeDepartmentId,
}: {
  requests: readonly AnalyticsHrRequestRow[];
  periods: readonly PayrollCutoffPeriod[];
  scopeDepartmentId: string | null;
}): HrRequestTrendPoint[] {
  const scoped = requests.filter(
    (req) =>
      req.status !== "draft" &&
      req.status !== "cancelled" &&
      (scopeDepartmentId === null || req.departmentId === scopeDepartmentId),
  );

  return periods.map((period) => {
    let cuti = 0;
    let izin = 0;
    let spl = 0;
    let abs = 0;

    for (const req of scoped) {
      if (!isHrRequestInCutoffPeriod(req, period.startDate, period.endDate)) {
        continue;
      }
      if (req.type === "leave") cuti += 1;
      else if (req.type === "permit") izin += 1;
      else if (req.type === "overtime") spl += 1;
      else if (req.type === "attendance_fix") abs += 1;
    }

    const shortMonth =
      SHORT_MONTH_LABELS[period.month - 1] ??
      INDONESIAN_MONTH_NAMES[period.month - 1] ??
      String(period.month);
    const shortYear = String(period.year).slice(-2);

    return {
      year: period.year,
      month: period.month,
      label: period.label,
      shortLabel: `${shortMonth} '${shortYear}`,
      startDate: period.startDate,
      endDate: period.endDate,
      cuti,
      izin,
      spl,
      abs,
      total: cuti + izin + spl + abs,
    };
  });
}

/**
 * 2. Agregasi Jam & Estimasi Biaya Lembur (SPL) per Departemen
 */
export function aggregateDepartmentOvertime({
  departments,
  requests,
  period,
  hrPolicy,
  scopeDepartmentId,
}: {
  departments: readonly AnalyticsDepartmentRow[];
  requests: readonly AnalyticsHrRequestRow[];
  period: PayrollCutoffPeriod;
  hrPolicy: HrCompensationPolicySetting;
  scopeDepartmentId: string | null;
}): OvertimeAnalyticsSummary {
  const visibleDepts = departments.filter(
    (d) =>
      d.isActive &&
      (scopeDepartmentId === null || d.id === scopeDepartmentId),
  );

  const map = new Map<string, DepartmentOvertimePoint>(
    visibleDepts.map((dept) => [
      dept.id,
      {
        departmentId: dept.id,
        departmentCode: dept.code,
        departmentName: dept.name,
        requestCount: 0,
        approvedHours: 0,
        pendingHours: 0,
        totalHours: 0,
        approvedCostIdr: 0,
        pendingCostIdr: 0,
        totalEstimatedCostIdr: 0,
      },
    ]),
  );

  for (const req of requests) {
    if (req.type !== "overtime") continue;
    if (
      scopeDepartmentId !== null &&
      req.departmentId !== scopeDepartmentId
    ) {
      continue;
    }
    if (
      req.status !== "approved" &&
      req.status !== "pending_hr" &&
      req.status !== "waiting_lead"
    ) {
      continue;
    }
    if (!isHrRequestInCutoffPeriod(req, period.startDate, period.endDate)) {
      continue;
    }

    let bucket = map.get(req.departmentId);
    if (!bucket) {
      bucket = {
        departmentId: req.departmentId,
        departmentCode: req.departmentCode,
        departmentName: req.departmentName,
        requestCount: 0,
        approvedHours: 0,
        pendingHours: 0,
        totalHours: 0,
        approvedCostIdr: 0,
        pendingCostIdr: 0,
        totalEstimatedCostIdr: 0,
      };
      map.set(req.departmentId, bucket);
    }

    const metrics = computeOvertimeRowMetrics(req, hrPolicy);
    bucket.requestCount += 1;

    if (req.status === "approved") {
      bucket.approvedHours += metrics.durationHours;
      bucket.approvedCostIdr += metrics.estimatedPayIdr;
    } else {
      bucket.pendingHours += metrics.durationHours;
      bucket.pendingCostIdr += metrics.estimatedPayIdr;
    }
  }

  const byDepartment = Array.from(map.values())
    .map((item) => {
      const approvedHours = Number(item.approvedHours.toFixed(2));
      const pendingHours = Number(item.pendingHours.toFixed(2));
      const totalHours = Number((approvedHours + pendingHours).toFixed(2));
      const totalEstimatedCostIdr = item.approvedCostIdr + item.pendingCostIdr;
      return {
        ...item,
        approvedHours,
        pendingHours,
        totalHours,
        totalEstimatedCostIdr,
      };
    })
    .sort(
      (a, b) =>
        b.totalHours - a.totalHours ||
        b.totalEstimatedCostIdr - a.totalEstimatedCostIdr ||
        a.departmentCode.localeCompare(b.departmentCode),
    );

  let totalRequests = 0;
  let totalApprovedHours = 0;
  let totalPendingHours = 0;
  let totalApprovedCostIdr = 0;
  let totalPendingCostIdr = 0;

  for (const dept of byDepartment) {
    totalRequests += dept.requestCount;
    totalApprovedHours += dept.approvedHours;
    totalPendingHours += dept.pendingHours;
    totalApprovedCostIdr += dept.approvedCostIdr;
    totalPendingCostIdr += dept.pendingCostIdr;
  }

  const roundedApproved = Number(totalApprovedHours.toFixed(2));
  const roundedPending = Number(totalPendingHours.toFixed(2));

  return {
    byDepartment,
    totalRequests,
    totalApprovedHours: roundedApproved,
    totalPendingHours: roundedPending,
    totalHours: Number((roundedApproved + roundedPending).toFixed(2)),
    totalApprovedCostIdr,
    totalPendingCostIdr,
    totalEstimatedCostIdr: totalApprovedCostIdr + totalPendingCostIdr,
  };
}

/**
 * 3. Agregasi Komposisi Status Aset & Total Denda Berjalan/Final
 */
export function aggregateAssetStatusAndFines({
  assets,
  assetCategories,
  assetLoans,
  assetLoanPolicy,
  period,
  scopeDepartmentId,
  referenceDateIso,
}: {
  assets: readonly AnalyticsAssetRow[];
  assetCategories: readonly AssetCategoryRecord[];
  assetLoans: readonly AnalyticsAssetLoanRow[];
  assetLoanPolicy: AssetLoanPolicySetting;
  period: PayrollCutoffPeriod;
  scopeDepartmentId: string | null;
  referenceDateIso: string;
}): AssetStatusComposition {
  const categoryById = new Map(assetCategories.map((c) => [c.id, c]));

  const scopedLoans = assetLoans.filter(
    (loan) =>
      scopeDepartmentId === null || loan.departmentId === scopeDepartmentId,
  );

  const activeLoanByAssetId = new Map<string, AnalyticsAssetLoanRow>();
  let runningFineIdr = 0;
  let overdueLoansCount = 0;
  let activeBorrowedCount = 0;

  for (const loan of scopedLoans) {
    if (loan.status !== "dipinjam" && loan.status !== "terlambat") {
      continue;
    }
    activeLoanByAssetId.set(loan.assetId, loan);

    const category = loan.categoryId
      ? (categoryById.get(loan.categoryId) ?? null)
      : null;
    const finePreview = calculateLoanFinePreview({
      dateDue: loan.dateDue,
      comparisonDate: referenceDateIso,
      policy: assetLoanPolicy,
      category,
    });

    const isOverdue =
      loan.status === "terlambat" || finePreview.rawOverdueDays > 0;
    if (isOverdue) {
      overdueLoansCount += 1;
      runningFineIdr += finePreview.fineAmount;
    } else {
      activeBorrowedCount += 1;
    }
  }

  let finalFineIdr = 0;
  let returnedInPeriodCount = 0;

  for (const loan of scopedLoans) {
    if (loan.status !== "dikembalikan") continue;
    const effectiveReturnDate = loan.dateReturn ?? loan.dateBorrow;
    if (
      effectiveReturnDate >= period.startDate &&
      effectiveReturnDate <= period.endDate
    ) {
      returnedInPeriodCount += 1;
      finalFineIdr += Math.max(0, Math.round(loan.fineAmountSnapshot ?? 0));
    }
  }

  let tersedia = 0;
  let dipinjam = 0;
  let terlambat = 0;
  let rusak = 0;

  if (scopeDepartmentId === null) {
    for (const asset of assets) {
      if (asset.status === "rusak") {
        rusak += 1;
      } else if (asset.status === "tersedia") {
        tersedia += 1;
      } else {
        const activeLoan = activeLoanByAssetId.get(asset.id);
        const category = asset.categoryId
          ? (categoryById.get(asset.categoryId) ?? null)
          : null;
        const isOverdue =
          activeLoan !== undefined &&
          (activeLoan.status === "terlambat" ||
            calculateLoanFinePreview({
              dateDue: activeLoan.dateDue,
              comparisonDate: referenceDateIso,
              policy: assetLoanPolicy,
              category,
            }).rawOverdueDays > 0);

        if (isOverdue) {
          terlambat += 1;
        } else {
          dipinjam += 1;
        }
      }
    }
  } else {
    // Scope Lead: pool tersedia & rusak dari katalog + pinjaman aktif/terlambat khusus departemen sendiri
    for (const asset of assets) {
      if (asset.status === "rusak") {
        rusak += 1;
      } else if (asset.status === "tersedia") {
        tersedia += 1;
      }
    }
    dipinjam = activeBorrowedCount;
    terlambat = overdueLoansCount;
  }

  return {
    tersedia,
    dipinjam,
    terlambat,
    rusak,
    totalAssets: tersedia + dipinjam + terlambat + rusak,
    activeBorrowedCount,
    overdueLoansCount,
    returnedInPeriodCount,
    runningFineIdr,
    finalFineIdr,
    combinedFineIdr: runningFineIdr + finalFineIdr,
  };
}

/**
 * 4. Agregasi Performa SLA Tiket Antar Divisi (On-Time vs Breach per divisi tujuan)
 */
export function aggregateTicketSlaByDivision({
  departments,
  tickets,
  period,
  scopeDepartmentId,
  referenceNowIso,
}: {
  departments: readonly AnalyticsDepartmentRow[];
  tickets: readonly AnalyticsTicketRow[];
  period: PayrollCutoffPeriod;
  scopeDepartmentId: string | null;
  referenceNowIso: string;
}): TicketSlaAnalyticsSummary {
  const visibleDepts = departments.filter(
    (d) =>
      d.isActive &&
      (scopeDepartmentId === null || d.id === scopeDepartmentId),
  );

  const map = new Map<
    string,
    {
      departmentId: string;
      departmentCode: string;
      departmentName: string;
      onTimeCount: number;
      breachCount: number;
    }
  >(
    visibleDepts.map((dept) => [
      dept.id,
      {
        departmentId: dept.id,
        departmentCode: dept.code,
        departmentName: dept.name,
        onTimeCount: 0,
        breachCount: 0,
      },
    ]),
  );

  for (const ticket of tickets) {
    if (
      scopeDepartmentId !== null &&
      ticket.targetDepartmentId !== scopeDepartmentId
    ) {
      continue;
    }
    if (!isTicketInCutoffPeriod(ticket, period.startDate, period.endDate)) {
      continue;
    }

    let bucket = map.get(ticket.targetDepartmentId);
    if (!bucket) {
      bucket = {
        departmentId: ticket.targetDepartmentId,
        departmentCode: ticket.targetDepartmentCode,
        departmentName: ticket.targetDepartmentName,
        onTimeCount: 0,
        breachCount: 0,
      };
      map.set(ticket.targetDepartmentId, bucket);
    }

    const outcome = evaluateTicketSlaOutcome(ticket, referenceNowIso);
    if (outcome === "Breach") {
      bucket.breachCount += 1;
    } else {
      bucket.onTimeCount += 1;
    }
  }

  const byTargetDepartment: DepartmentTicketSlaPoint[] = Array.from(
    map.values(),
  )
    .map((entry) => {
      const totalCount = entry.onTimeCount + entry.breachCount;
      const onTimeRatePercent =
        totalCount > 0
          ? Math.round((entry.onTimeCount / totalCount) * 100)
          : 0;
      const breachRatePercent =
        totalCount > 0 ? 100 - onTimeRatePercent : 0;

      return {
        ...entry,
        totalCount,
        onTimeRatePercent,
        breachRatePercent,
      };
    })
    .sort(
      (a, b) =>
        b.totalCount - a.totalCount ||
        a.onTimeRatePercent - b.onTimeRatePercent ||
        a.departmentCode.localeCompare(b.departmentCode),
    );

  let totalOnTime = 0;
  let totalBreach = 0;
  for (const item of byTargetDepartment) {
    totalOnTime += item.onTimeCount;
    totalBreach += item.breachCount;
  }
  const totalTickets = totalOnTime + totalBreach;
  const overallOnTimeRatePercent =
    totalTickets > 0 ? Math.round((totalOnTime / totalTickets) * 100) : 0;

  return {
    byTargetDepartment,
    totalTickets,
    totalOnTime,
    totalBreach,
    overallOnTimeRatePercent,
  };
}

export function countExportableRowsForPeriod({
  hrRequests,
  assetLoans,
  tickets,
  period,
  referenceDateIso,
}: {
  hrRequests: readonly AnalyticsHrRequestRow[];
  assetLoans: readonly AnalyticsAssetLoanRow[];
  tickets: readonly AnalyticsTicketRow[];
  period: PayrollCutoffPeriod;
  referenceDateIso: string;
}): ExportDatasetRowCounts {
  let overtime = 0;
  let personalHr = 0;

  for (const req of hrRequests) {
    if (req.status === "draft") continue;
    if (!isHrRequestInCutoffPeriod(req, period.startDate, period.endDate)) {
      continue;
    }
    if (req.type === "overtime") {
      overtime += 1;
    } else {
      personalHr += 1;
    }
  }

  let loansCount = 0;
  for (const loan of assetLoans) {
    if (
      isAssetLoanInCutoffPeriod(
        loan,
        period.startDate,
        period.endDate,
        referenceDateIso,
      )
    ) {
      loansCount += 1;
    }
  }

  let ticketsCount = 0;
  for (const ticket of tickets) {
    if (isTicketInCutoffPeriod(ticket, period.startDate, period.endDate)) {
      ticketsCount += 1;
    }
  }

  return {
    overtime,
    hr_requests: personalHr,
    asset_loans: loansCount,
    ticket_sla: ticketsCount,
  };
}

export interface RawAnalyticsDataset {
  departments: AnalyticsDepartmentRow[];
  hrRequests: AnalyticsHrRequestRow[];
  assetCategories: AssetCategoryRecord[];
  assets: AnalyticsAssetRow[];
  assetLoans: AnalyticsAssetLoanRow[];
  tickets: AnalyticsTicketRow[];
}

export function buildDashboardAnalyticsBundle({
  actor,
  dataset,
  hrPolicy,
  assetLoanPolicy,
  periodInput,
  referenceNow = new Date(),
}: {
  actor: Pick<ActiveEmployeeSession, "role" | "departmentId">;
  dataset: RawAnalyticsDataset;
  hrPolicy: HrCompensationPolicySetting;
  assetLoanPolicy: AssetLoanPolicySetting;
  periodInput: AnalyticsPeriodInput;
  referenceNow?: Date;
}): DashboardAnalyticsBundle {
  const scope = resolveAnalyticsScope(actor, dataset.departments);
  const payrollCutoffDay = hrPolicy.payrollCutoffDay;
  const selectedPeriod = getPayrollCutoffPeriod({
    year: periodInput.year,
    month: periodInput.month,
    cutoffDay: payrollCutoffDay,
  });

  const trailingPeriods = getTrailingCutoffPeriods({
    year: periodInput.year,
    month: periodInput.month,
    cutoffDay: payrollCutoffDay,
    count: 6,
  });

  const referenceNowIso = referenceNow.toISOString();
  const referenceDateIso = toWibIsoDate(referenceNow);

  const hrRequestTrend = aggregateHrRequestTrend({
    requests: dataset.hrRequests,
    periods: trailingPeriods,
    scopeDepartmentId: scope.departmentId,
  });

  const overtimeSummary = aggregateDepartmentOvertime({
    departments: dataset.departments,
    requests: dataset.hrRequests,
    period: selectedPeriod,
    hrPolicy,
    scopeDepartmentId: scope.departmentId,
  });

  const assetComposition = aggregateAssetStatusAndFines({
    assets: dataset.assets,
    assetCategories: dataset.assetCategories,
    assetLoans: dataset.assetLoans,
    assetLoanPolicy,
    period: selectedPeriod,
    scopeDepartmentId: scope.departmentId,
    referenceDateIso,
  });

  const ticketSlaSummary = aggregateTicketSlaByDivision({
    departments: dataset.departments,
    tickets: dataset.tickets,
    period: selectedPeriod,
    scopeDepartmentId: scope.departmentId,
    referenceNowIso,
  });

  const exportRowCounts: ExportDatasetRowCounts = scope.canExportCsv
    ? countExportableRowsForPeriod({
        hrRequests: dataset.hrRequests,
        assetLoans: dataset.assetLoans,
        tickets: dataset.tickets,
        period: selectedPeriod,
        referenceDateIso,
      })
    : {
        overtime: 0,
        hr_requests: 0,
        asset_loans: 0,
        ticket_sla: 0,
      };

  return {
    scope,
    selectedPeriod,
    payrollCutoffDay,
    hrRequestTrend,
    overtimeSummary,
    assetComposition,
    ticketSlaSummary,
    exportRowCounts,
  };
}

export async function loadRawAnalyticsDataset(
  actor: Pick<ActiveEmployeeSession, "role" | "departmentId">,
  executor?: DbOrTx,
): Promise<RawAnalyticsDataset> {
  assertAnalyticsAccess(actor);

  if (isDemoMode() && !executor) {
    return getDemoAnalyticsDataset();
  }

  const db = executor ?? getDb();
  const scopeDeptId = actor.role === "lead" ? actor.departmentId : null;

  const requesterEmp = alias(employees, "analytics_req_emp");
  const reqDept = alias(departments, "analytics_req_dept");
  const borrowerEmp = alias(employees, "analytics_borrower_emp");
  const borrowerDept = alias(departments, "analytics_borrower_dept");
  const ticketReporter = alias(employees, "analytics_ticket_reporter");
  const ticketAssignee = alias(employees, "analytics_ticket_assignee");
  const ticketSourceDept = alias(departments, "analytics_ticket_source_dept");
  const ticketTargetDept = alias(departments, "analytics_ticket_target_dept");

  const [
    deptRows,
    reqRows,
    categoryRows,
    assetRows,
    loanRows,
    ticketRows,
  ] = await Promise.all([
    db
      .select({
        id: departments.id,
        code: departments.code,
        name: departments.name,
        isActive: departments.isActive,
      })
      .from(departments)
      .orderBy(asc(departments.code)),
    db
      .select({
        id: requests.id,
        requestNo: requests.requestNo,
        type: requests.type,
        status: requests.status,
        requesterId: requests.requesterId,
        requesterNik: requesterEmp.nik,
        requesterName: requesterEmp.fullName,
        requesterContractType: requesterEmp.contractType,
        departmentId: requests.departmentId,
        departmentCode: reqDept.code,
        departmentName: reqDept.name,
        escalatedFromLead: requests.escalatedFromLead,
        rejectReason: requests.rejectReason,
        payload: requests.payload,
        submittedAt: requests.submittedAt,
        createdAt: requests.createdAt,
      })
      .from(requests)
      .innerJoin(requesterEmp, eq(requests.requesterId, requesterEmp.id))
      .innerJoin(reqDept, eq(requests.departmentId, reqDept.id))
      .where(
        scopeDeptId
          ? eq(requests.departmentId, scopeDeptId)
          : ne(requests.status, "draft"),
      )
      .orderBy(desc(requests.createdAt)),
    db
      .select({
        id: assetCategories.id,
        name: assetCategories.name,
        dailyFineOverride: assetCategories.dailyFineOverride,
        maxLoanDaysOverride: assetCategories.maxLoanDaysOverride,
        gracePeriodDaysOverride: assetCategories.gracePeriodDaysOverride,
      })
      .from(assetCategories)
      .orderBy(asc(assetCategories.name)),
    db
      .select({
        id: assets.id,
        code: assets.code,
        name: assets.name,
        categoryId: assets.categoryId,
        categoryName: assetCategories.name,
        status: assets.status,
      })
      .from(assets)
      .leftJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .orderBy(asc(assets.code)),
    db
      .select({
        id: assetLoans.id,
        loanNo: assetLoans.loanNo,
        assetId: assetLoans.assetId,
        assetCode: assets.code,
        assetName: assets.name,
        categoryId: assets.categoryId,
        categoryName: assetCategories.name,
        employeeId: assetLoans.employeeId,
        borrowerNik: borrowerEmp.nik,
        borrowerName: borrowerEmp.fullName,
        departmentId: borrowerEmp.departmentId,
        departmentCode: borrowerDept.code,
        departmentName: borrowerDept.name,
        dateBorrow: assetLoans.dateBorrow,
        dateDue: assetLoans.dateDue,
        dateReturn: assetLoans.dateReturn,
        status: assetLoans.status,
        dailyFineSnapshot: assetLoans.dailyFineSnapshot,
        lateDaysSnapshot: assetLoans.lateDaysSnapshot,
        fineAmountSnapshot: assetLoans.fineAmountSnapshot,
        notes: assetLoans.notes,
      })
      .from(assetLoans)
      .innerJoin(assets, eq(assetLoans.assetId, assets.id))
      .leftJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .innerJoin(borrowerEmp, eq(assetLoans.employeeId, borrowerEmp.id))
      .innerJoin(borrowerDept, eq(borrowerEmp.departmentId, borrowerDept.id))
      .where(
        scopeDeptId ? eq(borrowerEmp.departmentId, scopeDeptId) : undefined,
      )
      .orderBy(desc(assetLoans.dateBorrow)),
    db
      .select({
        id: tickets.id,
        ticketNo: tickets.ticketNo,
        reporterId: tickets.reporterId,
        reporterNik: ticketReporter.nik,
        reporterName: ticketReporter.fullName,
        sourceDepartmentId: tickets.sourceDepartmentId,
        sourceDepartmentCode: ticketSourceDept.code,
        sourceDepartmentName: ticketSourceDept.name,
        targetDepartmentId: tickets.targetDepartmentId,
        targetDepartmentCode: ticketTargetDept.code,
        targetDepartmentName: ticketTargetDept.name,
        assigneeNik: ticketAssignee.nik,
        assigneeName: ticketAssignee.fullName,
        category: tickets.category,
        priority: tickets.priority,
        status: tickets.status,
        title: tickets.title,
        erpRefNumber: tickets.erpRefNumber,
        slaDueAt: tickets.slaDueAt,
        resolvedAt: tickets.resolvedAt,
        closedAt: tickets.closedAt,
        createdAt: tickets.createdAt,
        updatedAt: tickets.updatedAt,
      })
      .from(tickets)
      .innerJoin(ticketReporter, eq(tickets.reporterId, ticketReporter.id))
      .innerJoin(
        ticketSourceDept,
        eq(tickets.sourceDepartmentId, ticketSourceDept.id),
      )
      .innerJoin(
        ticketTargetDept,
        eq(tickets.targetDepartmentId, ticketTargetDept.id),
      )
      .leftJoin(ticketAssignee, eq(tickets.assigneeId, ticketAssignee.id))
      .where(
        scopeDeptId ? eq(tickets.targetDepartmentId, scopeDeptId) : undefined,
      )
      .orderBy(desc(tickets.createdAt)),
  ]);

  return {
    departments: deptRows,
    hrRequests: reqRows.map((row) => ({
      id: row.id,
      requestNo: row.requestNo,
      type: row.type,
      status: row.status,
      requesterId: row.requesterId,
      requesterNik: row.requesterNik,
      requesterName: row.requesterName,
      requesterContractType: row.requesterContractType,
      departmentId: row.departmentId,
      departmentCode: row.departmentCode,
      departmentName: row.departmentName,
      escalatedFromLead: row.escalatedFromLead,
      rejectReason: row.rejectReason,
      payload: (row.payload ?? {}) as Record<string, unknown>,
      submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    })),
    assetCategories: categoryRows.map((cat) => ({
      id: cat.id,
      name: cat.name,
      dailyFineOverride:
        cat.dailyFineOverride !== null ? Number(cat.dailyFineOverride) : null,
      maxLoanDaysOverride: cat.maxLoanDaysOverride,
      gracePeriodDaysOverride: cat.gracePeriodDaysOverride,
    })),
    assets: assetRows.map((asset) => ({
      id: asset.id,
      code: asset.code,
      name: asset.name,
      categoryId: asset.categoryId,
      categoryName: asset.categoryName ?? "Tanpa Kategori",
      status: asset.status,
    })),
    assetLoans: loanRows.map((loan) => ({
      id: loan.id,
      loanNo: loan.loanNo,
      assetId: loan.assetId,
      assetCode: loan.assetCode,
      assetName: loan.assetName,
      categoryId: loan.categoryId,
      categoryName: loan.categoryName ?? "Tanpa Kategori",
      employeeId: loan.employeeId,
      borrowerNik: loan.borrowerNik,
      borrowerName: loan.borrowerName,
      departmentId: loan.departmentId,
      departmentCode: loan.departmentCode,
      departmentName: loan.departmentName,
      dateBorrow: loan.dateBorrow,
      dateDue: loan.dateDue,
      dateReturn: loan.dateReturn,
      status: loan.status,
      dailyFineSnapshot:
        loan.dailyFineSnapshot !== null ? Number(loan.dailyFineSnapshot) : null,
      lateDaysSnapshot: loan.lateDaysSnapshot,
      fineAmountSnapshot:
        loan.fineAmountSnapshot !== null
          ? Number(loan.fineAmountSnapshot)
          : null,
      notes: loan.notes,
    })),
    tickets: ticketRows.map((ticket) => ({
      id: ticket.id,
      ticketNo: ticket.ticketNo,
      reporterId: ticket.reporterId,
      reporterNik: ticket.reporterNik,
      reporterName: ticket.reporterName,
      sourceDepartmentId: ticket.sourceDepartmentId,
      sourceDepartmentCode: ticket.sourceDepartmentCode,
      sourceDepartmentName: ticket.sourceDepartmentName,
      targetDepartmentId: ticket.targetDepartmentId,
      targetDepartmentCode: ticket.targetDepartmentCode,
      targetDepartmentName: ticket.targetDepartmentName,
      assigneeNik: ticket.assigneeNik ?? null,
      assigneeName: ticket.assigneeName ?? null,
      category: ticket.category,
      priority: ticket.priority,
      status: ticket.status,
      title: ticket.title,
      erpRefNumber: ticket.erpRefNumber ?? null,
      slaDueAt: ticket.slaDueAt.toISOString(),
      resolvedAt: ticket.resolvedAt ? ticket.resolvedAt.toISOString() : null,
      closedAt: ticket.closedAt ? ticket.closedAt.toISOString() : null,
      createdAt: ticket.createdAt.toISOString(),
      updatedAt: ticket.updatedAt.toISOString(),
    })),
  };
}

export async function getDashboardAnalytics(
  actor: Pick<ActiveEmployeeSession, "role" | "departmentId">,
  options?: {
    year?: string | number | null;
    month?: string | number | null;
    referenceNow?: Date;
    executor?: DbOrTx;
  },
): Promise<DashboardAnalyticsBundle> {
  assertAnalyticsAccess(actor);

  const referenceNow = options?.referenceNow ?? new Date();
  const [hrPolicy, assetLoanPolicy, dataset] = await Promise.all([
    getHrCompensationPolicy(options?.executor),
    getGlobalAssetLoanPolicy(),
    loadRawAnalyticsDataset(actor, options?.executor),
  ]);

  const fallbackPeriod = resolveDefaultCutoffPeriodInput(
    referenceNow,
    hrPolicy.payrollCutoffDay,
  );
  const periodInput = parseAnalyticsPeriodParams(
    { year: options?.year, month: options?.month },
    fallbackPeriod,
  );

  return buildDashboardAnalyticsBundle({
    actor,
    dataset,
    hrPolicy,
    assetLoanPolicy,
    periodInput,
    referenceNow,
  });
}
