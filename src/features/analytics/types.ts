import type { EmploymentContractType } from "@/shared/constants/defaults";
import type { PayrollCutoffPeriod } from "@/shared/lib/hr-rules";
import type { RequestStatus, RequestType } from "@/features/requests/types";
import type { TicketPriority, TicketStatus } from "@/features/tickets/types";

export const ANALYTICS_EXPORT_DATASETS = [
  "overtime",
  "hr_requests",
  "asset_loans",
  "ticket_sla",
] as const;

export type AnalyticsExportDataset =
  (typeof ANALYTICS_EXPORT_DATASETS)[number];

export interface AnalyticsPeriodInput {
  year: number;
  month: number;
}

export interface AnalyticsScopeInfo {
  kind: "company" | "department";
  badgeLabel: string;
  departmentId: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  canExportCsv: boolean;
}

/**
 * 1. Tren Pengajuan HR (6 periode cut-off terakhir)
 */
export interface HrRequestTrendPoint {
  year: number;
  month: number;
  label: string;
  shortLabel: string;
  startDate: string;
  endDate: string;
  cuti: number;
  izin: number;
  spl: number;
  abs: number;
  total: number;
}

/**
 * 2. Jam & Estimasi Biaya Lembur (SPL) per Departemen pada periode cut-off terpilih
 */
export interface DepartmentOvertimePoint {
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  requestCount: number;
  approvedHours: number;
  pendingHours: number;
  totalHours: number;
  approvedCostIdr: number;
  pendingCostIdr: number;
  totalEstimatedCostIdr: number;
}

export interface OvertimeAnalyticsSummary {
  byDepartment: DepartmentOvertimePoint[];
  totalRequests: number;
  totalApprovedHours: number;
  totalPendingHours: number;
  totalHours: number;
  totalApprovedCostIdr: number;
  totalPendingCostIdr: number;
  totalEstimatedCostIdr: number;
}

/**
 * 3. Komposisi Status Aset & Total Denda Berjalan/Final
 */
export interface AssetStatusComposition {
  tersedia: number;
  dipinjam: number;
  terlambat: number;
  rusak: number;
  totalAssets: number;
  activeBorrowedCount: number;
  overdueLoansCount: number;
  returnedInPeriodCount: number;
  runningFineIdr: number;
  finalFineIdr: number;
  combinedFineIdr: number;
}

/**
 * 4. Performa SLA Tiket Antar Divisi (On-Time vs Breach per divisi tujuan)
 */
export interface DepartmentTicketSlaPoint {
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  onTimeCount: number;
  breachCount: number;
  totalCount: number;
  onTimeRatePercent: number;
  breachRatePercent: number;
}

export interface TicketSlaAnalyticsSummary {
  byTargetDepartment: DepartmentTicketSlaPoint[];
  totalTickets: number;
  totalOnTime: number;
  totalBreach: number;
  overallOnTimeRatePercent: number;
}

export interface ExportDatasetRowCounts {
  overtime: number;
  hr_requests: number;
  asset_loans: number;
  ticket_sla: number;
}

export interface DashboardAnalyticsBundle {
  scope: AnalyticsScopeInfo;
  selectedPeriod: PayrollCutoffPeriod;
  payrollCutoffDay: number;
  hrRequestTrend: HrRequestTrendPoint[];
  overtimeSummary: OvertimeAnalyticsSummary;
  assetComposition: AssetStatusComposition;
  ticketSlaSummary: TicketSlaAnalyticsSummary;
  exportRowCounts: ExportDatasetRowCounts;
}

/**
 * Normalized raw records used by pure aggregation & CSV builders
 * so both Live Neon DB queries, Demo Mode fixtures, and unit tests
 * execute identical business rules.
 */
export interface AnalyticsDepartmentRow {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface AnalyticsHrRequestRow {
  id: string;
  requestNo: string;
  type: RequestType;
  status: RequestStatus;
  requesterId: string;
  requesterNik: string;
  requesterName: string;
  requesterContractType: EmploymentContractType;
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  escalatedFromLead: boolean;
  rejectReason: string | null;
  payload: Record<string, unknown>;
  submittedAt: string | null;
  createdAt: string;
}

export interface AnalyticsAssetRow {
  id: string;
  code: string;
  name: string;
  categoryId: string | null;
  categoryName: string;
  status: "tersedia" | "dipinjam" | "rusak";
}

export interface AnalyticsAssetLoanRow {
  id: string;
  loanNo: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  categoryId: string | null;
  categoryName: string;
  employeeId: string;
  borrowerNik: string;
  borrowerName: string;
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  dateBorrow: string;
  dateDue: string;
  dateReturn: string | null;
  status: "draft" | "dipinjam" | "terlambat" | "dikembalikan" | "dibatalkan";
  dailyFineSnapshot: number | null;
  lateDaysSnapshot: number | null;
  fineAmountSnapshot: number | null;
  notes: string | null;
}

export interface AnalyticsTicketRow {
  id: string;
  ticketNo: string;
  reporterId: string;
  reporterNik: string;
  reporterName: string;
  sourceDepartmentId: string;
  sourceDepartmentCode: string;
  sourceDepartmentName: string;
  targetDepartmentId: string;
  targetDepartmentCode: string;
  targetDepartmentName: string;
  assigneeNik: string | null;
  assigneeName: string | null;
  category: string;
  priority: TicketPriority;
  status: TicketStatus;
  title: string;
  erpRefNumber: string | null;
  slaDueAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
