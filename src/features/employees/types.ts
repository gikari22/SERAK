import type { EmploymentContractType } from "@/shared/constants/defaults";
import type {
  EmploymentStatus,
  RehireStatus,
  UserRole,
} from "@/shared/constants/roles";

export interface DepartmentOption {
  id: string;
  code: string;
  name: string;
}

export interface ApproverOption {
  id: string;
  nik: string;
  fullName: string;
  role: UserRole;
  departmentName: string;
}

export interface EmployeeListItem {
  id: string;
  nik: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  managerId: string | null;
  managerName: string | null;
  role: UserRole;
  status: EmploymentStatus;
  contractType: EmploymentContractType;
  mustChangePassword: boolean;
  rehireEligible: RehireStatus | null;
  currentJoinDate: string;
  exitDate: string | null;
}

export interface EmploymentHistoryRecord {
  id: string;
  periodNo: number;
  departmentCode: string;
  departmentName: string;
  jobTitle: string | null;
  joinDate: string;
  endDate: string | null;
  exitType: EmploymentStatus | null;
  exitReason: string | null;
  rehireEligible: RehireStatus | null;
}

export interface ClearanceInventoryAssetItem {
  id: string;
  code: string;
  name: string;
  categoryName: string;
  location: string | null;
  assignedAt: string | null;
  status: "tersedia" | "dipinjam" | "rusak";
}

export interface ClearanceActiveLoanItem {
  id: string;
  loanNo: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  dateBorrow: string;
  dateDue: string;
  status: "dipinjam" | "terlambat";
}

export interface ClearanceSubscriptionSeatItem {
  id: string;
  subscriptionId: string;
  subscriptionName: string;
  vendor: string;
  category: string;
  accountEmail: string | null;
  assignedAt: string;
}

export interface EmployeeOffboardingClearance {
  employeeId: string;
  permanentAssets: ClearanceInventoryAssetItem[];
  activeLoans: ClearanceActiveLoanItem[];
  activeSubscriptionSeats: ClearanceSubscriptionSeatItem[];
  totalClearanceItems: number;
}

export interface OffboardingWorkloadSummary {
  activeAssetLoansCount: number;
  permanentInventoryAssetsCount?: number;
  activeSubscriptionSeatsCount?: number;
  pendingOwnRequestsCount: number;
  pendingLeadApprovalsCount: number;
  directSubordinatesCount: number;
  assignedOpenTicketsCount: number;
}

export interface EmployeeTrackRecordSummary {
  totalAssetLoans: number;
  lateAssetLoansCount: number;
  totalFineAmount: number;
  totalHrRequests: number;
  totalTicketsReported: number;
}

export interface EmployeeDetailBundle {
  employee: EmployeeListItem & {
    erpEmployeeId: string | null;
    exitReason: string | null;
    hrNotes: string | null;
  };
  histories: EmploymentHistoryRecord[];
  workload: OffboardingWorkloadSummary;
  clearance: EmployeeOffboardingClearance;
  trackRecord: EmployeeTrackRecordSummary;
}

export interface EmployeeFilterInput {
  search?: string;
  status?: EmploymentStatus | "all";
  departmentId?: string | "all";
}

export interface CsvImportRowError {
  lineNumber: number;
  identifier: string;
  message: string;
}

export interface CsvPreviewResult {
  kind: "departments" | "employees";
  totalRows: number;
  validCount: number;
  errors: CsvImportRowError[];
  sampleRows: Array<Record<string, string>>;
}

export interface EmployeeActionState {
  ok?: boolean;
  message?: string;
  success?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
}
