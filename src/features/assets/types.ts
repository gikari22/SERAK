/**
 * Tipe domain aset & peminjaman selaras dengan `src/db/schema/assets.ts`
 * dan enum di `src/db/schema/enums.ts`.
 */
export type AssetStatus = "tersedia" | "dipinjam" | "rusak";

export type AssetAllocationMode = "peminjaman" | "inventaris";

export type InventoryPicType = "employee" | "department" | "unassigned";

export type InventoryPicFilter = "all" | InventoryPicType;

export type LoanStatus =
  | "draft"
  | "dipinjam"
  | "terlambat"
  | "dikembalikan"
  | "dibatalkan";

export type CatalogStatusFilter =
  | "all"
  | "tersedia"
  | "dipinjam"
  | "terlambat"
  | "rusak";

export type LoanStatusFilter =
  | "all"
  | "draft"
  | "dipinjam"
  | "terlambat"
  | "dikembalikan"
  | "dibatalkan";

export interface AssetCategoryRecord {
  id: string;
  name: string;
  dailyFineOverride: number | null;
  maxLoanDaysOverride: number | null;
  gracePeriodDaysOverride: number | null;
  maintenanceDepartmentId?: string | null;
  maintenanceDepartmentCode?: string | null;
  maintenanceDepartmentName?: string | null;
}

export interface AssetCatalogItem {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  categoryName: string;
  allocationMode: AssetAllocationMode;
  assignedEmployeeId: string | null;
  assignedEmployeeName: string | null;
  ownerDepartmentId: string | null;
  ownerDepartmentCode?: string | null;
  ownerDepartmentName: string | null;
  departmentLeadName: string | null;
  maintenanceDepartmentId?: string | null;
  maintenanceDepartmentCode?: string | null;
  maintenanceDepartmentName?: string | null;
  location: string | null;
  assignedAt: string | null;
  status: AssetStatus;
  conditionNote: string | null;
  currentBorrowerName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceTicketOutcome {
  status: "created" | "reused" | "unconfigured";
  ticketId: string | null;
  ticketNo: string | null;
  existingTicketNumber: string | null;
  reused: boolean;
  targetDepartmentId: string | null;
  targetDepartmentName: string | null;
}

export interface AssetLoanRecord {
  id: string;
  loanNo: string;
  employeeId: string;
  borrowerNik: string;
  borrowerName: string;
  borrowerDepartment: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  categoryId: string;
  categoryName: string;
  dateBorrow: string;
  dateDue: string;
  dateReturn: string | null;
  returnedAt?: string | null;
  status: LoanStatus;
  notes: string | null;
  dailyFineSnapshot: number | null;
  lateDaysSnapshot: number | null;
  fineAmountSnapshot: number | null;
  confirmedByName: string | null;
  returnedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LoanFinePreview {
  rawOverdueDays: number;
  gracePeriodDays: number;
  lateDays: number;
  effectiveDailyFine: number;
  fineEnabled: boolean;
  fineAmount: number;
  maxLoanDays: number;
  isOverdue: boolean;
}
