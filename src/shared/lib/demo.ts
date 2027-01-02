import {
  DEFAULT_APPROVAL_RULES,
  DEFAULT_HR_COMPENSATION_POLICY,
  type EmploymentContractType,
} from "@/shared/constants/defaults";
import {
  DEFAULT_ENABLED_MODULES,
  normalizeEnabledModules,
  type EnabledModulesMap,
} from "@/features/feature-flags/helpers";
import {
  USER_ROLES,
  type EmploymentStatus,
  type RehireStatus,
  type UserRole,
} from "@/shared/constants/roles";
import { formatDateWib, ROLE_LABELS } from "@/shared/lib/format";
import { calculateAnnualLeaveEntitlement } from "@/shared/lib/hr-rules";
import type { NotificationFeedItem } from "@/shared/lib/notifications";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import type {
  AnnouncementCategory,
  AnnouncementItem,
  AnnouncementReadReceiptEntry,
  AnnouncementReadStats,
} from "@/features/announcements/types";
import {
  canEmployeeAcknowledgeAnnouncement,
  canEmployeeViewAnnouncement,
  canManageAnnouncements,
  computeReadReceiptPercentage,
  isAnnouncementExpired,
  sortAnnouncementsPinnedFirst,
} from "@/features/announcements/helpers";
import type {
  ApprovalEscalationSweepResult,
  EscalatedRequestSummary,
} from "@/features/approvals/escalation";
import {
  isApprovalSlaOverdue,
  isDelegationActiveOnDate,
  resolveEffectiveApprover,
} from "@/features/approvals/helpers";
import type {
  ApprovalQueueItem,
  ApproverDelegationRecord,
  DelegateCandidate,
} from "@/features/approvals/types";
import type {
  AssetCatalogItem,
  AssetCategoryRecord,
  AssetLoanRecord,
} from "@/features/assets/types";
import type {
  ChatterEntityType,
  EntityAuthorizationTarget,
  RawChatterAuditRecord,
  RawChatterNoteRecord,
} from "@/features/chatter/types";
import type {
  ApproverOption,
  DepartmentOption,
  EmployeeDetailBundle,
  EmployeeFilterInput,
  EmployeeListItem,
  EmployeeOffboardingClearance,
  EmploymentHistoryRecord,
  OffboardingWorkloadSummary,
} from "@/features/employees/types";
import type { NotificationRecord } from "@/features/notifications/types";
import {
  ATTENDANCE_ISSUE_LABELS,
  LEAVE_SUBTYPE_LABELS,
  PERMIT_CATEGORY_LABELS,
} from "@/features/requests/mock-data";
import type {
  HrRequestItem,
  LeaveBalanceSummary,
  LeavePayload,
  RequestActorProfile,
  RequestPayload,
  TeamLeaveCalendarItem,
} from "@/features/requests/types";
import type {
  ApprovalRuleRecord,
  AssetCategoryRecord as SettingsAssetCategoryRecord,
} from "@/features/settings/types";
import {
  getSubscriptionRenewalStatus,
  normalizeMonthlyCostIdr,
  toWibIsoDate,
} from "@/features/subscriptions/helpers";
import type {
  DepartmentTeamSeatItem,
  MySubscriptionSeatItem,
  SoftwareSubscriptionRecord,
  SubscriptionBillingCycle,
  SubscriptionSeatRecord,
  SubscriptionSeatStatus,
  SubscriptionStatus,
  SubscriptionsWorkspaceBundle,
} from "@/features/subscriptions/types";
import type {
  TicketAssigneeOption,
  TicketDepartmentOption,
  TicketItem,
} from "@/features/tickets/types";

export const DEMO_ROLE_COOKIE = "serak_demo_role";
export const DEMO_SIMULATED_ACTION_MESSAGE =
  "[Mode Demo] Aksi disimulasikan, tidak disimpan ke database.";
export const DEMO_BANNER_TEXT =
  "Mode Demo — Perubahan hanya simulasi dan tidak disimpan ke database";

function parseBooleanFlag(raw: string | undefined): boolean {
  return raw?.trim().toLowerCase() === "true";
}

/**
 * Mengevaluasi apakah aplikasi berjalan dalam Mode Demo / Sandbox.
 * - Client: membaca literal `process.env.NEXT_PUBLIC_DEMO_MODE` agar ter-inline oleh compiler Next.js.
 * - Server: membaca `process.env.DEMO_MODE` (fallback ke `NEXT_PUBLIC_DEMO_MODE` bila `DEMO_MODE` tidak diset).
 */
export function isDemoMode(
  source?: Record<string, string | undefined>,
): boolean {
  if (source) {
    if (source.DEMO_MODE !== undefined && source.DEMO_MODE.trim() !== "") {
      return parseBooleanFlag(source.DEMO_MODE);
    }
    return parseBooleanFlag(source.NEXT_PUBLIC_DEMO_MODE);
  }

  if (typeof window !== "undefined") {
    return parseBooleanFlag(process.env.NEXT_PUBLIC_DEMO_MODE);
  }

  if (
    process.env.DEMO_MODE !== undefined &&
    process.env.DEMO_MODE.trim() !== ""
  ) {
    return parseBooleanFlag(process.env.DEMO_MODE);
  }

  return parseBooleanFlag(process.env.NEXT_PUBLIC_DEMO_MODE);
}

export function parseDemoRole(raw: string | null | undefined): UserRole | null {
  if (!raw) {
    return null;
  }
  const normalized = raw.trim().toLowerCase();
  return (USER_ROLES as readonly string[]).includes(normalized)
    ? (normalized as UserRole)
    : null;
}

export function parseDemoRoleFromCookieHeader(
  cookieHeader: string | null | undefined,
): UserRole | null {
  if (!cookieHeader) {
    return null;
  }
  const segments = cookieHeader.split(";");
  for (const segment of segments) {
    const eqIdx = segment.indexOf("=");
    if (eqIdx === -1) {
      continue;
    }
    const key = segment.slice(0, eqIdx).trim();
    if (key === DEMO_ROLE_COOKIE) {
      const rawVal = decodeURIComponent(segment.slice(eqIdx + 1).trim());
      return parseDemoRole(rawVal);
    }
  }
  return null;
}

export function getDemoCookieOptions(
  isProduction: boolean = process.env.NODE_ENV === "production",
) {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    path: "/",
    secure: isProduction,
    maxAge: 60 * 60 * 8, // 8 jam
  };
}

// ============================================================================
// 1. DEPARTEMEN (IT, HRGA, WH, OPS, FIN)
// ============================================================================

const DEPT_IT_ID = "10000000-0000-4000-8000-000000000001";
const DEPT_HRGA_ID = "10000000-0000-4000-8000-000000000002";
const DEPT_WH_ID = "10000000-0000-4000-8000-000000000003";
const DEPT_OPS_ID = "10000000-0000-4000-8000-000000000004";
const DEPT_FIN_ID = "10000000-0000-4000-8000-000000000005";

export interface DemoDepartmentRecord {
  id: string;
  code: "IT" | "HRGA" | "WH" | "OPS" | "FIN";
  name: string;
  isActive: boolean;
}

export const DEMO_DEPARTMENTS: readonly DemoDepartmentRecord[] = [
  {
    id: DEPT_IT_ID,
    code: "IT",
    name: "Information Technology",
    isActive: true,
  },
  {
    id: DEPT_HRGA_ID,
    code: "HRGA",
    name: "Human Resources & General Affairs",
    isActive: true,
  },
  {
    id: DEPT_WH_ID,
    code: "WH",
    name: "Warehouse & Logistics",
    isActive: true,
  },
  {
    id: DEPT_OPS_ID,
    code: "OPS",
    name: "Operations",
    isActive: true,
  },
  {
    id: DEPT_FIN_ID,
    code: "FIN",
    name: "Finance & Accounting",
    isActive: true,
  },
];

const DEPARTMENT_BY_ID = new Map(DEMO_DEPARTMENTS.map((d) => [d.id, d]));

// ============================================================================
// 2. AKUN DEMO (4 ROLE) & DIREKTORI KARYAWAN
// ============================================================================

const EMP_KRY001_ID = "20000000-0000-4000-8000-000000000001";
const EMP_SPV001_ID = "20000000-0000-4000-8000-000000000002";
const EMP_HRG001_ID = "20000000-0000-4000-8000-000000000003";
const EMP_ADM001_ID = "20000000-0000-4000-8000-000000000004";
const EMP_SPV002_ID = "20000000-0000-4000-8000-000000000005";
const EMP_SPV003_ID = "20000000-0000-4000-8000-000000000006";
const EMP_KRY002_ID = "20000000-0000-4000-8000-000000000007";
const EMP_KRY003_ID = "20000000-0000-4000-8000-000000000008";
const EMP_KRY004_ID = "20000000-0000-4000-8000-000000000009";
const EMP_KRY005_ID = "20000000-0000-4000-8000-000000000010";
const EMP_KRY007_ID = "20000000-0000-4000-8000-000000000011";
const EMP_KRY015_ID = "20000000-0000-4000-8000-000000000012";
const EMP_HL001_ID = "20000000-0000-4000-8000-000000000013";
const EMP_HL002_ID = "20000000-0000-4000-8000-000000000014";

export interface DemoEmployeeFixture {
  id: string;
  authUserId: string;
  nik: string;
  erpEmployeeId: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
  departmentId: string;
  managerId: string | null;
  role: UserRole;
  isSystemOwner?: boolean;
  status: EmploymentStatus;
  contractType: EmploymentContractType;
  jobTitle: string;
  mustChangePassword: boolean;
  rehireEligible: RehireStatus | null;
  currentJoinDate: string;
  exitDate: string | null;
  exitReason: string | null;
  hrNotes: string | null;
  leaveQuotaDays: number;
  leaveUsedDays: number;
}

export const DEMO_EMPLOYEES: readonly DemoEmployeeFixture[] = [
  {
    id: EMP_KRY001_ID,
    authUserId: "21000000-0000-4000-8000-000000000001",
    nik: "KRY001",
    erpEmployeeId: "ERP-WH-001",
    fullName: "Operator Gudang",
    email: null,
    phone: "081280001001",
    departmentId: DEPT_WH_ID,
    managerId: EMP_SPV001_ID,
    role: "employee",
    status: "active",
    contractType: "pkwtt",
    jobTitle: "Warehouse Operator",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2024-06-01",
    exitDate: null,
    exitReason: null,
    hrNotes: "Disiplin operasional tinggi, bersertifikat K3 dasar gudang.",
    leaveQuotaDays: 12,
    leaveUsedDays: 2,
  },
  {
    id: EMP_SPV001_ID,
    authUserId: "21000000-0000-4000-8000-000000000002",
    nik: "SPV001",
    erpEmployeeId: "ERP-WH-SPV1",
    fullName: "Supervisor Gudang",
    email: "spv.wh@serak.local",
    phone: "081280002001",
    departmentId: DEPT_WH_ID,
    managerId: null,
    role: "lead",
    status: "active",
    contractType: "pkwtt",
    jobTitle: "Warehouse Supervisor",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2023-05-15",
    exitDate: null,
    exitReason: null,
    hrNotes: "Koordinator shift utama gudang pusat & transit.",
    leaveQuotaDays: 12,
    leaveUsedDays: 3,
  },
  {
    id: EMP_HRG001_ID,
    authUserId: "21000000-0000-4000-8000-000000000003",
    nik: "HRG001",
    erpEmployeeId: "ERP-HR-001",
    fullName: "Staf HR & GA",
    email: "hr@serak.local",
    phone: "081280003001",
    departmentId: DEPT_HRGA_ID,
    managerId: null,
    role: "hr_ga",
    status: "active",
    contractType: "pkwtt",
    jobTitle: "HR & GA Specialist",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2023-03-01",
    exitDate: null,
    exitReason: null,
    hrNotes: "PIC approval lapis 2 HR & inventaris GA.",
    leaveQuotaDays: 12,
    leaveUsedDays: 4,
  },
  {
    id: EMP_ADM001_ID,
    authUserId: "21000000-0000-4000-8000-000000000004",
    nik: "ADM001",
    erpEmployeeId: "ERP-IT-001",
    fullName: "Admin Sistem SERAK",
    email: "admin@serak.local",
    phone: "081280004001",
    departmentId: DEPT_IT_ID,
    managerId: null,
    role: "admin",
    isSystemOwner: true,
    status: "active",
    contractType: "pkwtt",
    jobTitle: "IT System Administrator",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2023-01-10",
    exitDate: null,
    exitReason: null,
    hrNotes: "Administrator infrastruktur & integrasi ERP.",
    leaveQuotaDays: 12,
    leaveUsedDays: 1,
  },
  {
    id: EMP_SPV002_ID,
    authUserId: "21000000-0000-4000-8000-000000000005",
    nik: "SPV002",
    erpEmployeeId: "ERP-OPS-SPV1",
    fullName: "Budi Santoso",
    email: "budi.ops@serak.local",
    phone: "081280005001",
    departmentId: DEPT_OPS_ID,
    managerId: null,
    role: "lead",
    status: "active",
    contractType: "pkwtt",
    jobTitle: "Operations Supervisor",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2023-08-01",
    exitDate: null,
    exitReason: null,
    hrNotes: null,
    leaveQuotaDays: 12,
    leaveUsedDays: 2,
  },
  {
    id: EMP_SPV003_ID,
    authUserId: "21000000-0000-4000-8000-000000000006",
    nik: "SPV003",
    erpEmployeeId: "ERP-FIN-SPV1",
    fullName: "Rina Kartika",
    email: "rina.fin@serak.local",
    phone: "081280006001",
    departmentId: DEPT_FIN_ID,
    managerId: null,
    role: "lead",
    status: "active",
    contractType: "pkwtt",
    jobTitle: "Finance Lead",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2024-01-15",
    exitDate: null,
    exitReason: null,
    hrNotes: null,
    leaveQuotaDays: 12,
    leaveUsedDays: 5,
  },
  {
    id: EMP_KRY002_ID,
    authUserId: "21000000-0000-4000-8000-000000000007",
    nik: "KRY002",
    erpEmployeeId: "ERP-IT-002",
    fullName: "Dimas Pratama",
    email: "dimas.it@serak.local",
    phone: "081280007001",
    departmentId: DEPT_IT_ID,
    managerId: EMP_ADM001_ID,
    role: "employee",
    status: "active",
    contractType: "pkwtt",
    jobTitle: "IT Support Engineer",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2024-03-01",
    exitDate: null,
    exitReason: null,
    hrNotes: null,
    leaveQuotaDays: 12,
    leaveUsedDays: 3,
  },
  {
    id: EMP_KRY003_ID,
    authUserId: "21000000-0000-4000-8000-000000000008",
    nik: "KRY003",
    erpEmployeeId: "ERP-HR-003",
    fullName: "Siti Nurhaliza",
    email: "siti.hr@serak.local",
    phone: "081280008001",
    departmentId: DEPT_HRGA_ID,
    managerId: EMP_HRG001_ID,
    role: "employee",
    status: "active",
    contractType: "pkwtt",
    jobTitle: "HR Administration",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2024-06-10",
    exitDate: null,
    exitReason: null,
    hrNotes: null,
    leaveQuotaDays: 12,
    leaveUsedDays: 2,
  },
  {
    id: EMP_KRY004_ID,
    authUserId: "21000000-0000-4000-8000-000000000009",
    nik: "KRY004",
    erpEmployeeId: "ERP-FIN-004",
    fullName: "Hendra Wijaya",
    email: "hendra.fin@serak.local",
    phone: "081280009001",
    departmentId: DEPT_FIN_ID,
    managerId: EMP_SPV003_ID,
    role: "employee",
    status: "active",
    contractType: "pkwtt",
    jobTitle: "Accounting Staff",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2024-09-01",
    exitDate: null,
    exitReason: null,
    hrNotes: null,
    leaveQuotaDays: 12,
    leaveUsedDays: 1,
  },
  {
    id: EMP_KRY005_ID,
    authUserId: "21000000-0000-4000-8000-000000000010",
    nik: "KRY005",
    erpEmployeeId: "ERP-OPS-005",
    fullName: "Agus Setiawan",
    email: null,
    phone: "081280010001",
    departmentId: DEPT_OPS_ID,
    managerId: EMP_SPV002_ID,
    role: "employee",
    status: "active",
    contractType: "pkwtt",
    jobTitle: "Senior Technician",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2025-02-01",
    exitDate: null,
    exitReason: null,
    hrNotes: null,
    leaveQuotaDays: 12,
    leaveUsedDays: 2,
  },
  {
    id: EMP_KRY007_ID,
    authUserId: "21000000-0000-4000-8000-000000000011",
    nik: "KRY007",
    erpEmployeeId: "ERP-WH-007",
    fullName: "Fajar Ramadhan",
    email: null,
    phone: "081280011001",
    departmentId: DEPT_WH_ID,
    managerId: EMP_SPV001_ID,
    role: "employee",
    status: "active",
    contractType: "pkwt",
    jobTitle: "Inventory Clerk",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2025-10-15",
    exitDate: null,
    exitReason: null,
    hrNotes: null,
    leaveQuotaDays: 12,
    leaveUsedDays: 0,
  },
  {
    id: EMP_KRY015_ID,
    authUserId: "21000000-0000-4000-8000-000000000012",
    nik: "KRY015",
    erpEmployeeId: "ERP-OPS-015",
    fullName: "Ardiansyah Putra",
    email: "ardiansyah.ops@serak.local",
    phone: "081280012001",
    departmentId: DEPT_OPS_ID,
    managerId: EMP_SPV002_ID,
    role: "employee",
    status: "resigned",
    contractType: "pkwt",
    jobTitle: "Field Coordinator",
    mustChangePassword: false,
    rehireEligible: "eligible",
    currentJoinDate: "2024-04-01",
    exitDate: "2026-10-31",
    exitReason: "Mengundurkan diri baik-baik karena relokasi keluarga.",
    hrNotes: "Serah terima aset lengkap, direkomendasikan bila melamar kembali.",
    leaveQuotaDays: 12,
    leaveUsedDays: 6,
  },
  {
    id: EMP_HL001_ID,
    authUserId: "21000000-0000-4000-8000-000000000013",
    nik: "HL001",
    erpEmployeeId: "ERP-WH-HL01",
    fullName: "Joko Susilo",
    email: null,
    phone: "081280013001",
    departmentId: DEPT_WH_ID,
    managerId: EMP_SPV001_ID,
    role: "employee",
    status: "active",
    contractType: "harian_lepas",
    jobTitle: "Helper Gudang",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2025-07-01",
    exitDate: null,
    exitReason: null,
    hrNotes: "Tenaga harian lepas area bongkar muat gudang pusat.",
    leaveQuotaDays: 0,
    leaveUsedDays: 0,
  },
  {
    id: EMP_HL002_ID,
    authUserId: "21000000-0000-4000-8000-000000000014",
    nik: "HL002",
    erpEmployeeId: "ERP-OPS-HL02",
    fullName: "Slamet Riyadi",
    email: null,
    phone: "081280014001",
    departmentId: DEPT_OPS_ID,
    managerId: EMP_SPV002_ID,
    role: "employee",
    status: "active",
    contractType: "harian_lepas",
    jobTitle: "Crew Lapangan",
    mustChangePassword: false,
    rehireEligible: null,
    currentJoinDate: "2025-11-01",
    exitDate: null,
    exitReason: null,
    hrNotes: "Tenaga harian lepas operasional & distribusi lapangan.",
    leaveQuotaDays: 0,
    leaveUsedDays: 0,
  },
];

const EMPLOYEE_BY_ID = new Map(DEMO_EMPLOYEES.map((e) => [e.id, e]));

function toActiveSession(emp: DemoEmployeeFixture): ActiveEmployeeSession {
  return {
    id: emp.id,
    authUserId: emp.authUserId,
    nik: emp.nik,
    fullName: emp.fullName,
    email: emp.email,
    departmentId: emp.departmentId,
    managerId: emp.managerId,
    role: emp.role,
    isSystemOwner: emp.isSystemOwner === true,
    status: "active",
    mustChangePassword: false,
  };
}

export const DEMO_ACCOUNTS: Record<UserRole, ActiveEmployeeSession> = {
  employee: toActiveSession(EMPLOYEE_BY_ID.get(EMP_KRY001_ID)!),
  lead: toActiveSession(EMPLOYEE_BY_ID.get(EMP_SPV001_ID)!),
  hr_ga: toActiveSession(EMPLOYEE_BY_ID.get(EMP_HRG001_ID)!),
  admin: toActiveSession(EMPLOYEE_BY_ID.get(EMP_ADM001_ID)!),
};

export interface DemoRoleCardItem {
  role: UserRole;
  buttonLabel: "Karyawan" | "Lead" | "HR/GA" | "Admin";
  nik: string;
  fullName: string;
  departmentCode: string;
  summary: string;
}

export const DEMO_ROLE_CARDS: readonly DemoRoleCardItem[] = [
  {
    role: "employee",
    buttonLabel: "Karyawan",
    nik: DEMO_ACCOUNTS.employee.nik,
    fullName: DEMO_ACCOUNTS.employee.fullName,
    departmentCode: "WH",
    summary: "Ajukan cuti/izin/SPL, pinjam aset, & lapor tiket divisi",
  },
  {
    role: "lead",
    buttonLabel: "Lead",
    nik: DEMO_ACCOUNTS.lead.nik,
    fullName: DEMO_ACCOUNTS.lead.fullName,
    departmentCode: "WH",
    summary: "Approval tahap 1 tim gudang, delegasi approver, & pantau tiket",
  },
  {
    role: "hr_ga",
    buttonLabel: "HR/GA",
    nik: DEMO_ACCOUNTS.hr_ga.nik,
    fullName: DEMO_ACCOUNTS.hr_ga.fullName,
    departmentCode: "HRGA",
    summary: "Approval final & eskalasi, kelola karyawan/CSV, & katalog aset",
  },
  {
    role: "admin",
    buttonLabel: "Admin",
    nik: DEMO_ACCOUNTS.admin.nik,
    fullName: DEMO_ACCOUNTS.admin.fullName,
    departmentCode: "IT",
    summary:
      "Owner Sistem: akses penuh seluruh modul, kontrol feature flags global, kebijakan & SLA",
  },
];

export function getDemoSession(role: UserRole): ActiveEmployeeSession {
  return { ...DEMO_ACCOUNTS[role] };
}

// ============================================================================
// 3. KATALOG ASET & PINJAMAN
// ============================================================================

const CAT_IT_ID = "30000000-0000-4000-8000-000000000001";
const CAT_WH_ID = "30000000-0000-4000-8000-000000000002";
const CAT_GA_ID = "30000000-0000-4000-8000-000000000003";

export const DEMO_ASSET_CATEGORIES: readonly AssetCategoryRecord[] = [
  {
    id: CAT_GA_ID,
    name: "Inventaris Operasional & GA",
    dailyFineOverride: null,
    maxLoanDaysOverride: 5,
    gracePeriodDaysOverride: 1,
    maintenanceDepartmentId: DEPT_HRGA_ID,
    maintenanceDepartmentCode: "HRGA",
    maintenanceDepartmentName: "Human Resources & General Affairs",
  },
  {
    id: CAT_WH_ID,
    name: "Peralatan Gudang & K3",
    dailyFineOverride: null,
    maxLoanDaysOverride: null,
    gracePeriodDaysOverride: null,
    maintenanceDepartmentId: DEPT_HRGA_ID,
    maintenanceDepartmentCode: "HRGA",
    maintenanceDepartmentName: "Human Resources & General Affairs",
  },
  {
    id: CAT_IT_ID,
    name: "Perangkat IT & Scanner",
    dailyFineOverride: 25000,
    maxLoanDaysOverride: 7,
    gracePeriodDaysOverride: 0,
    maintenanceDepartmentId: DEPT_IT_ID,
    maintenanceDepartmentCode: "IT",
    maintenanceDepartmentName: "Information Technology",
  },
];

const AST_001_ID = "31000000-0000-4000-8000-000000000001";
const AST_002_ID = "31000000-0000-4000-8000-000000000002";
const AST_003_ID = "31000000-0000-4000-8000-000000000003";
const AST_004_ID = "31000000-0000-4000-8000-000000000004";
const AST_005_ID = "31000000-0000-4000-8000-000000000005";
const AST_006_ID = "31000000-0000-4000-8000-000000000006";
const AST_007_ID = "31000000-0000-4000-8000-000000000007";
const AST_008_ID = "31000000-0000-4000-8000-000000000008";
const AST_009_ID = "31000000-0000-4000-8000-000000000009";
const AST_010_ID = "31000000-0000-4000-8000-000000000010";
const AST_011_ID = "31000000-0000-4000-8000-000000000011";
const INV_001_ID = "31000000-0000-4000-8000-000000000101";
const INV_002_ID = "31000000-0000-4000-8000-000000000102";
const INV_003_ID = "31000000-0000-4000-8000-000000000103";
const INV_004_ID = "31000000-0000-4000-8000-000000000104";
const INV_005_ID = "31000000-0000-4000-8000-000000000105";

export const DEMO_ASSETS: readonly AssetCatalogItem[] = [
  {
    id: AST_008_ID,
    code: "AST-GA-001",
    name: "Proyektor Portabel Ruang Training",
    categoryId: CAT_GA_ID,
    categoryName: "Inventaris Operasional & GA",
    allocationMode: "peminjaman",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Lemari Pool GA Lt. 1",
    assignedAt: null,
    status: "tersedia",
    conditionNote: "Termasuk kabel HDMI 5 meter dan remote.",
    currentBorrowerName: null,
    createdAt: "2026-05-14T03:00:00.000Z",
    updatedAt: "2026-12-21T08:00:00.000Z",
  },
  {
    id: AST_001_ID,
    code: "AST-IT-001",
    name: "Barcode Scanner Zebra DS2278",
    categoryId: CAT_IT_ID,
    categoryName: "Perangkat IT & Scanner",
    allocationMode: "peminjaman",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Rak Pool IT Lt. 2",
    assignedAt: null,
    status: "dipinjam",
    conditionNote: "Lengkap dengan cradle USB dan baterai cadangan.",
    currentBorrowerName: "Operator Gudang",
    createdAt: "2026-01-12T03:00:00.000Z",
    updatedAt: "2026-12-14T08:00:00.000Z",
  },
  {
    id: AST_002_ID,
    code: "AST-IT-002",
    name: "Laptop ThinkPad L14 Lapangan",
    categoryId: CAT_IT_ID,
    categoryName: "Perangkat IT & Scanner",
    allocationMode: "peminjaman",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Rak Pool IT Lt. 2",
    assignedAt: null,
    status: "tersedia",
    conditionNote: "Unit prima, charger 65W & tas kerja termasuk.",
    currentBorrowerName: null,
    createdAt: "2026-02-05T03:00:00.000Z",
    updatedAt: "2026-12-20T09:15:00.000Z",
  },
  {
    id: AST_003_ID,
    code: "AST-IT-003",
    name: 'Tablet Android Stok Opname 10"',
    categoryId: CAT_IT_ID,
    categoryName: "Perangkat IT & Scanner",
    allocationMode: "peminjaman",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Rak Pool IT Lt. 2",
    assignedAt: null,
    status: "tersedia",
    conditionNote: "Sudah terpasang pelindung karet dan aplikasi scanner.",
    currentBorrowerName: null,
    createdAt: "2026-03-10T04:00:00.000Z",
    updatedAt: "2026-12-22T06:00:00.000Z",
  },
  {
    id: AST_004_ID,
    code: "AST-WH-001",
    name: "Hand Pallet Hydraulic 2.5 Ton",
    categoryId: CAT_WH_ID,
    categoryName: "Peralatan Gudang & K3",
    allocationMode: "peminjaman",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Pool Alat Gudang Utama",
    assignedAt: null,
    status: "dipinjam",
    conditionNote: "Roda nilon telah diganti November 2026.",
    currentBorrowerName: "Fajar Ramadhan",
    createdAt: "2025-11-18T02:00:00.000Z",
    updatedAt: "2026-12-26T02:30:00.000Z",
  },
  {
    id: AST_005_ID,
    code: "AST-WH-002",
    name: "Timbangan Digital Lantai 300 kg",
    categoryId: CAT_WH_ID,
    categoryName: "Peralatan Gudang & K3",
    allocationMode: "peminjaman",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Pool Alat Gudang Utama",
    assignedAt: null,
    status: "tersedia",
    conditionNote: "Terkalibrasi 01 Des 2026.",
    currentBorrowerName: null,
    createdAt: "2025-10-04T02:00:00.000Z",
    updatedAt: "2026-12-01T07:00:00.000Z",
  },
  {
    id: AST_006_ID,
    code: "AST-WH-003",
    name: "Set Helm & Rompi Safety Visitor (5 pcs)",
    categoryId: CAT_WH_ID,
    categoryName: "Peralatan Gudang & K3",
    allocationMode: "peminjaman",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Pos Security & K3 Gudang",
    assignedAt: null,
    status: "tersedia",
    conditionNote: "Dibersihkan rutin setiap Jumat.",
    currentBorrowerName: null,
    createdAt: "2026-04-02T02:00:00.000Z",
    updatedAt: "2026-12-19T10:00:00.000Z",
  },
  {
    id: AST_007_ID,
    code: "AST-WH-004",
    name: "Label Printer Thermal Gudang B",
    categoryId: CAT_WH_ID,
    categoryName: "Peralatan Gudang & K3",
    allocationMode: "peminjaman",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    maintenanceDepartmentId: DEPT_IT_ID,
    maintenanceDepartmentCode: "IT",
    maintenanceDepartmentName: "Information Technology",
    location: "Bengkel Maintenance GA",
    assignedAt: null,
    status: "rusak",
    conditionNote: "Printhead bergaris putih, menunggu sparepart vendor GA.",
    currentBorrowerName: null,
    createdAt: "2025-08-22T02:00:00.000Z",
    updatedAt: "2026-12-18T11:30:00.000Z",
  },
  {
    id: AST_009_ID,
    code: "AST-OPS-001",
    name: "HT Motorola Lapangan (Set 2 Unit)",
    categoryId: CAT_GA_ID,
    categoryName: "Inventaris Operasional & GA",
    allocationMode: "peminjaman",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Lemari Pool GA Lt. 1",
    assignedAt: null,
    status: "dipinjam",
    conditionNote: "Baterai terisi penuh dengan belt-clip & charger dock.",
    currentBorrowerName: "Agus Setiawan",
    createdAt: "2026-02-18T02:00:00.000Z",
    updatedAt: "2026-12-27T03:00:00.000Z",
  },
  {
    id: AST_010_ID,
    code: "AST-GA-002",
    name: "Tangga Aluminium Teleskopik 3.8m",
    categoryId: CAT_GA_ID,
    categoryName: "Inventaris Operasional & GA",
    allocationMode: "peminjaman",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Bengkel Maintenance GA",
    assignedAt: null,
    status: "rusak",
    conditionNote: "Kunci pengait anak tangga ke-4 aus, sedang diganti teknisi GA.",
    currentBorrowerName: null,
    createdAt: "2025-09-10T02:00:00.000Z",
    updatedAt: "2026-12-20T04:30:00.000Z",
  },
  {
    id: AST_011_ID,
    code: "AST-IT-004",
    name: "Mobile Printer Bluetooth Gudang",
    categoryId: CAT_IT_ID,
    categoryName: "Perangkat IT & Scanner",
    allocationMode: "peminjaman",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Rak Pool IT Lt. 2",
    assignedAt: null,
    status: "dipinjam",
    conditionNote: "Termasuk 2 roll kertas label termal 58mm.",
    currentBorrowerName: "Slamet Riyadi",
    createdAt: "2026-04-12T02:00:00.000Z",
    updatedAt: "2026-12-19T03:00:00.000Z",
  },
  // --- Inventaris Permanen & Aset Fasilitas (v1.4) ---
  {
    id: INV_001_ID,
    code: "INV-IT-001",
    name: "Laptop Kerja ThinkPad E14 Gen 5",
    categoryId: CAT_IT_ID,
    categoryName: "Perangkat IT & Scanner",
    allocationMode: "inventaris",
    assignedEmployeeId: EMP_KRY001_ID,
    assignedEmployeeName: "Operator Gudang",
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Pos Admin Gudang A — Meja WH-01",
    assignedAt: "2024-06-05T03:00:00.000Z",
    status: "tersedia",
    conditionNote: "Inventaris kerja tetap lengkap dengan charger 65W & mouse wireless.",
    currentBorrowerName: null,
    createdAt: "2024-06-01T03:00:00.000Z",
    updatedAt: "2026-12-10T04:00:00.000Z",
  },
  {
    id: INV_002_ID,
    code: "INV-GA-001",
    name: "Set Meja & Kursi Kerja Ergonomis",
    categoryId: CAT_GA_ID,
    categoryName: "Inventaris Operasional & GA",
    allocationMode: "inventaris",
    assignedEmployeeId: EMP_KRY001_ID,
    assignedEmployeeName: "Operator Gudang",
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Pos Admin Gudang A — Meja WH-01",
    assignedAt: "2024-06-05T03:00:00.000Z",
    status: "tersedia",
    conditionNote: "Meja kayu lapis 120cm + kursi mesh hitam.",
    currentBorrowerName: null,
    createdAt: "2024-06-01T03:00:00.000Z",
    updatedAt: "2026-11-15T04:00:00.000Z",
  },
  {
    id: INV_003_ID,
    code: "INV-WH-001",
    name: "Timbangan Lantai Industrial 1 Ton",
    categoryId: CAT_WH_ID,
    categoryName: "Peralatan Gudang & K3",
    allocationMode: "inventaris",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: DEPT_WH_ID,
    ownerDepartmentCode: "WH",
    ownerDepartmentName: "Warehouse & Logistics",
    departmentLeadName: "Supervisor Gudang",
    location: "Dermaga Bongkar Muat Gudang Utama",
    assignedAt: "2025-01-10T03:00:00.000Z",
    status: "tersedia",
    conditionNote: "Fasilitas tetap divisi gudang, kalibrasi tahunan aktif.",
    currentBorrowerName: null,
    createdAt: "2025-01-10T03:00:00.000Z",
    updatedAt: "2026-12-01T04:00:00.000Z",
  },
  {
    id: INV_004_ID,
    code: "INV-GA-002",
    name: "Dispenser Air Panas/Dingin Pantry",
    categoryId: CAT_GA_ID,
    categoryName: "Inventaris Operasional & GA",
    allocationMode: "inventaris",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: DEPT_HRGA_ID,
    ownerDepartmentCode: "HRGA",
    ownerDepartmentName: "Human Resources & General Affairs",
    departmentLeadName: "Staf HR & GA",
    location: "Pantry Karyawan Lantai 2",
    assignedAt: "2025-03-01T03:00:00.000Z",
    status: "tersedia",
    conditionNote: "Pembersihan tangki rutin tiap tanggal 1 oleh GA.",
    currentBorrowerName: null,
    createdAt: "2025-03-01T03:00:00.000Z",
    updatedAt: "2026-12-05T04:00:00.000Z",
  },
  {
    id: INV_005_ID,
    code: "INV-IT-002",
    name: 'Monitor LED Dell 24" Cadangan',
    categoryId: CAT_IT_ID,
    categoryName: "Perangkat IT & Scanner",
    allocationMode: "inventaris",
    assignedEmployeeId: null,
    assignedEmployeeName: null,
    ownerDepartmentId: null,
    ownerDepartmentCode: null,
    ownerDepartmentName: null,
    departmentLeadName: null,
    location: "Gudang IT — Rak Cadangan B2",
    assignedAt: null,
    status: "tersedia",
    conditionNote: "Unit baru siap ditugaskan ke karyawan baru.",
    currentBorrowerName: null,
    createdAt: "2026-10-12T03:00:00.000Z",
    updatedAt: "2026-12-18T04:00:00.000Z",
  },
];

export const DEMO_ASSET_LOANS: readonly AssetLoanRecord[] = [
  {
    id: "32000000-0000-4000-8000-000000000001",
    loanNo: "PINJ/2026/0005",
    employeeId: EMP_SPV001_ID,
    borrowerNik: "SPV001",
    borrowerName: "Supervisor Gudang",
    borrowerDepartment: "Warehouse & Logistics",
    assetId: AST_003_ID,
    assetCode: "AST-IT-003",
    assetName: 'Tablet Android Stok Opname 10"',
    categoryId: CAT_IT_ID,
    categoryName: "Perangkat IT & Scanner",
    dateBorrow: "2026-12-29",
    dateDue: "2027-01-02",
    dateReturn: null,
    returnedAt: null,
    status: "draft",
    notes: "Menunggu konfirmasi serah terima fisik oleh GA.",
    dailyFineSnapshot: null,
    lateDaysSnapshot: null,
    fineAmountSnapshot: null,
    confirmedByName: null,
    returnedByName: null,
    createdAt: "2026-12-28T09:15:00.000Z",
    updatedAt: "2026-12-28T09:15:00.000Z",
  },
  {
    id: "32000000-0000-4000-8000-000000000002",
    loanNo: "PINJ/2026/0004",
    employeeId: EMP_KRY007_ID,
    borrowerNik: "KRY007",
    borrowerName: "Fajar Ramadhan",
    borrowerDepartment: "Warehouse & Logistics",
    assetId: AST_004_ID,
    assetCode: "AST-WH-001",
    assetName: "Hand Pallet Hydraulic 2.5 Ton",
    categoryId: CAT_WH_ID,
    categoryName: "Peralatan Gudang & K3",
    dateBorrow: "2026-12-27",
    dateDue: "2027-01-02",
    dateReturn: null,
    returnedAt: null,
    status: "dipinjam",
    notes: "Bongkar muat kontainer bahan baku area dermaga 2.",
    dailyFineSnapshot: null,
    lateDaysSnapshot: null,
    fineAmountSnapshot: null,
    confirmedByName: "Staf HR & GA",
    returnedByName: null,
    createdAt: "2026-12-27T02:30:00.000Z",
    updatedAt: "2026-12-27T02:30:00.000Z",
  },
  {
    id: "32000000-0000-4000-8000-000000000003",
    loanNo: "PINJ/2026/0003",
    employeeId: EMP_KRY001_ID,
    borrowerNik: "KRY001",
    borrowerName: "Operator Gudang",
    borrowerDepartment: "Warehouse & Logistics",
    assetId: AST_001_ID,
    assetCode: "AST-IT-001",
    assetName: "Barcode Scanner Zebra DS2278",
    categoryId: CAT_IT_ID,
    categoryName: "Perangkat IT & Scanner",
    dateBorrow: "2026-12-14",
    dateDue: "2026-12-21",
    dateReturn: null,
    returnedAt: null,
    status: "terlambat",
    notes: "Stok opname rak C dan D gudang transit.",
    dailyFineSnapshot: null,
    lateDaysSnapshot: null,
    fineAmountSnapshot: null,
    confirmedByName: "Staf HR & GA",
    returnedByName: null,
    createdAt: "2026-12-14T08:00:00.000Z",
    updatedAt: "2026-12-22T00:05:00.000Z",
  },
  {
    id: "32000000-0000-4000-8000-000000000004",
    loanNo: "PINJ/2026/0002",
    employeeId: EMP_KRY001_ID,
    borrowerNik: "KRY001",
    borrowerName: "Operator Gudang",
    borrowerDepartment: "Warehouse & Logistics",
    assetId: AST_002_ID,
    assetCode: "AST-IT-002",
    assetName: "Laptop ThinkPad L14 Lapangan",
    categoryId: CAT_IT_ID,
    categoryName: "Perangkat IT & Scanner",
    dateBorrow: "2026-12-08",
    dateDue: "2026-12-12",
    dateReturn: "2026-12-12",
    returnedAt: "2026-12-12T09:00:00.000Z",
    status: "dikembalikan",
    notes: "Input batch penerimaan barang gudang transit.",
    dailyFineSnapshot: 25000,
    lateDaysSnapshot: 0,
    fineAmountSnapshot: 0,
    confirmedByName: "Staf HR & GA",
    returnedByName: "Staf HR & GA",
    createdAt: "2026-12-08T03:00:00.000Z",
    updatedAt: "2026-12-12T09:00:00.000Z",
  },
  {
    id: "32000000-0000-4000-8000-000000000005",
    loanNo: "PINJ/2026/0001",
    employeeId: EMP_KRY005_ID,
    borrowerNik: "KRY005",
    borrowerName: "Agus Setiawan",
    borrowerDepartment: "Operations",
    assetId: AST_008_ID,
    assetCode: "AST-GA-001",
    assetName: "Proyektor Portabel Ruang Training",
    categoryId: CAT_GA_ID,
    categoryName: "Inventaris Operasional & GA",
    dateBorrow: "2026-12-01",
    dateDue: "2026-12-05",
    dateReturn: "2026-12-08",
    returnedAt: "2026-12-08T10:15:00.000Z",
    status: "dikembalikan",
    notes: "Briefing K3 kontraktor eksternal.",
    dailyFineSnapshot: 10000,
    lateDaysSnapshot: 2,
    fineAmountSnapshot: 20000,
    confirmedByName: "Staf HR & GA",
    returnedByName: "Staf HR & GA",
    createdAt: "2026-12-01T02:00:00.000Z",
    updatedAt: "2026-12-08T10:15:00.000Z",
  },
  {
    id: "32000000-0000-4000-8000-000000000006",
    loanNo: "PINJ/2026/0006",
    employeeId: EMP_KRY005_ID,
    borrowerNik: "KRY005",
    borrowerName: "Agus Setiawan",
    borrowerDepartment: "Operations",
    assetId: AST_009_ID,
    assetCode: "AST-OPS-001",
    assetName: "HT Motorola Lapangan (Set 2 Unit)",
    categoryId: CAT_GA_ID,
    categoryName: "Inventaris Operasional & GA",
    dateBorrow: "2026-12-27",
    dateDue: "2026-12-31",
    dateReturn: null,
    returnedAt: null,
    status: "dipinjam",
    notes: "Koordinasi pengawalan distribusi lintas gudang cabang.",
    dailyFineSnapshot: null,
    lateDaysSnapshot: null,
    fineAmountSnapshot: null,
    confirmedByName: "Staf HR & GA",
    returnedByName: null,
    createdAt: "2026-12-27T03:00:00.000Z",
    updatedAt: "2026-12-27T03:00:00.000Z",
  },
  {
    id: "32000000-0000-4000-8000-000000000007",
    loanNo: "PINJ/2026/0007",
    employeeId: EMP_HL002_ID,
    borrowerNik: "HL002",
    borrowerName: "Slamet Riyadi",
    borrowerDepartment: "Operations",
    assetId: AST_011_ID,
    assetCode: "AST-IT-004",
    assetName: "Mobile Printer Bluetooth Gudang",
    categoryId: CAT_IT_ID,
    categoryName: "Perangkat IT & Scanner",
    dateBorrow: "2026-12-19",
    dateDue: "2026-12-24",
    dateReturn: null,
    returnedAt: null,
    status: "terlambat",
    notes: "Cetak bukti serah terima lapangan rute Bekasi.",
    dailyFineSnapshot: null,
    lateDaysSnapshot: null,
    fineAmountSnapshot: null,
    confirmedByName: "Staf HR & GA",
    returnedByName: null,
    createdAt: "2026-12-19T03:00:00.000Z",
    updatedAt: "2026-12-25T00:05:00.000Z",
  },
  {
    id: "32000000-0000-4000-8000-000000000008",
    loanNo: "PINJ/2026/0008",
    employeeId: EMP_HL001_ID,
    borrowerNik: "HL001",
    borrowerName: "Joko Susilo",
    borrowerDepartment: "Warehouse & Logistics",
    assetId: AST_003_ID,
    assetCode: "AST-IT-003",
    assetName: 'Tablet Android Stok Opname 10"',
    categoryId: CAT_IT_ID,
    categoryName: "Perangkat IT & Scanner",
    dateBorrow: "2026-12-03",
    dateDue: "2026-12-06",
    dateReturn: "2026-12-08",
    returnedAt: "2026-12-08T11:00:00.000Z",
    status: "dikembalikan",
    notes: "Verifikasi barcode batch masuk gudang B.",
    dailyFineSnapshot: 25000,
    lateDaysSnapshot: 2,
    fineAmountSnapshot: 50000,
    confirmedByName: "Staf HR & GA",
    returnedByName: "Staf HR & GA",
    createdAt: "2026-12-03T02:00:00.000Z",
    updatedAt: "2026-12-08T11:00:00.000Z",
  },
];

// ============================================================================
// 4. PENGAJUAN HR (CUTI / IZIN / SPL / ABS) & APPROVAL
// ============================================================================

export interface DemoHrRequestFixture extends HrRequestItem {
  currentLeadId: string | null;
}

export const DEMO_HR_REQUESTS: readonly DemoHrRequestFixture[] = [
  {
    id: "40000000-0000-4000-8000-000000000001",
    requestNo: "IZIN/2026/0001",
    type: "permit",
    requesterId: EMP_KRY001_ID,
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "waiting_lead",
    submittedAt: "2026-12-29T01:30:00.000Z",
    leadWarningAt: "2026-12-29T03:30:00.000Z",
    leadDeadlineAt: "2026-12-29T09:30:00.000Z",
    isNearDeadline: true,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "permit",
      permitCategory: "urusan_pribadi",
      date: "2026-12-30",
      startTime: "08:00",
      endTime: "10:30",
      reason: "Mengurus administrasi perpanjangan SIM operasional di Satpas.",
    },
    attachmentFileName: "bukti-antrian-satpas.jpg",
    attachmentSizeBytes: 612_400,
    rejectReason: null,
    approvalHistory: [
      {
        id: "41000000-0000-4000-8000-000000000001",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Karyawan",
        action: "submit",
        note: "Pengajuan dikirim ke atasan langsung.",
        createdAt: "2026-12-29T01:30:00.000Z",
      },
    ],
    createdAt: "2026-12-29T01:30:00.000Z",
    updatedAt: "2026-12-29T01:30:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000002",
    requestNo: "IZIN/2026/0002",
    type: "permit",
    requesterId: EMP_KRY001_ID,
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: null,
    currentLeadName: null,
    status: "draft",
    submittedAt: null,
    leadWarningAt: null,
    leadDeadlineAt: null,
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "permit",
      permitCategory: "pulang_cepat",
      date: "2027-01-03",
      startTime: "15:30",
      endTime: "17:00",
      reason: "Kontrol kesehatan terjadwal di klinik rekanan.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-12-28T11:00:00.000Z",
    updatedAt: "2026-12-28T11:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000003",
    requestNo: "CUTI/2026/0002",
    type: "leave",
    requesterId: EMP_KRY007_ID,
    requesterNik: "KRY007",
    requesterName: "Fajar Ramadhan",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "waiting_lead",
    submittedAt: "2026-12-28T04:00:00.000Z",
    leadWarningAt: "2026-12-29T04:00:00.000Z",
    leadDeadlineAt: "2026-12-30T04:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "leave",
      leaveSubtype: "tahunan",
      startDate: "2027-01-05",
      endDate: "2027-01-06",
      durationDays: 2,
      reason: "Istirahat keluarga pasca jadwal stok opname akhir tahun.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [
      {
        id: "41000000-0000-4000-8000-000000000002",
        stepLevel: 1,
        actorName: "Fajar Ramadhan",
        actorRoleLabel: "Karyawan",
        action: "submit",
        note: "Pengajuan dikirim ke atasan langsung.",
        createdAt: "2026-12-28T04:00:00.000Z",
      },
    ],
    createdAt: "2026-12-28T04:00:00.000Z",
    updatedAt: "2026-12-28T04:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000004",
    requestNo: "SPL/2026/0001",
    type: "overtime",
    requesterId: EMP_KRY001_ID,
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "pending_hr",
    submittedAt: "2026-12-27T04:00:00.000Z",
    leadWarningAt: "2026-12-27T07:00:00.000Z",
    leadDeadlineAt: "2026-12-27T10:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "rencana",
      date: "2026-12-30",
      startTime: "17:00",
      endTime: "20:30",
      durationHours: 3.5,
      workDescription:
        "Menyelesaikan perhitungan stok opname tahunan rak A sampai D.",
      contractTypeSnapshot: "pkwtt",
      estimatedHourlyRate: 35000,
      estimatedOvertimePay: 122500,
    },
    attachmentFileName: "jadwal-spl-opname-des2026.pdf",
    attachmentSizeBytes: 428_500,
    rejectReason: null,
    approvalHistory: [
      {
        id: "41000000-0000-4000-8000-000000000003",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Karyawan",
        action: "submit",
        note: "Pengajuan dikirim ke atasan langsung.",
        createdAt: "2026-12-27T04:00:00.000Z",
      },
      {
        id: "41000000-0000-4000-8000-000000000004",
        stepLevel: 1,
        actorName: "Supervisor Gudang",
        actorRoleLabel: "Supervisor / Lead",
        action: "approve",
        note: "Target opname membutuhkan tambahan 3.5 jam.",
        createdAt: "2026-12-27T05:30:00.000Z",
      },
    ],
    createdAt: "2026-12-27T04:00:00.000Z",
    updatedAt: "2026-12-27T05:30:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000005",
    requestNo: "ABS/2026/0001",
    type: "attendance_fix",
    requesterId: EMP_KRY005_ID,
    requesterNik: "KRY005",
    requesterName: "Agus Setiawan",
    departmentId: DEPT_OPS_ID,
    departmentName: "Operations",
    currentLeadId: EMP_SPV002_ID,
    currentLeadName: "Budi Santoso",
    status: "pending_hr",
    submittedAt: "2026-12-26T06:00:00.000Z",
    leadWarningAt: "2026-12-26T18:00:00.000Z",
    leadDeadlineAt: "2026-12-27T06:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: true,
    escalatedAt: "2026-12-27T06:05:00.000Z",
    payload: {
      kind: "attendance_fix",
      issueCategory: "kendala_mesin_absen",
      date: "2026-12-26",
      expectedClockIn: "07:55",
      expectedClockOut: "17:02",
      reason: "Mesin fingerprint gerbang area operasi offline saat shift pagi.",
    },
    attachmentFileName: "foto-mesin-absen-error.png",
    attachmentSizeBytes: 1_120_000,
    rejectReason: null,
    approvalHistory: [
      {
        id: "41000000-0000-4000-8000-000000000005",
        stepLevel: 1,
        actorName: "Agus Setiawan",
        actorRoleLabel: "Karyawan",
        action: "submit",
        note: "Koreksi absen dikirim.",
        createdAt: "2026-12-26T06:00:00.000Z",
      },
      {
        id: "41000000-0000-4000-8000-000000000006",
        stepLevel: 1,
        actorName: "Sistem SERAK",
        actorRoleLabel: "Otomatis",
        action: "escalate",
        note: "Batas respon Lead (24 jam) terlewati. Otomatis tembus ke antrean HR.",
        createdAt: "2026-12-27T06:05:00.000Z",
      },
    ],
    createdAt: "2026-12-26T06:00:00.000Z",
    updatedAt: "2026-12-27T06:05:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000006",
    requestNo: "CUTI/2026/0001",
    type: "leave",
    requesterId: EMP_KRY001_ID,
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-12-20T03:00:00.000Z",
    leadWarningAt: "2026-12-21T03:00:00.000Z",
    leadDeadlineAt: "2026-12-22T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "leave",
      leaveSubtype: "tahunan",
      startDate: "2026-12-29",
      endDate: "2026-12-30",
      durationDays: 2,
      reason: "Keperluan keluarga akhir tahun di Bandung.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [
      {
        id: "41000000-0000-4000-8000-000000000007",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Karyawan",
        action: "submit",
        note: "Pengajuan dikirim ke atasan langsung.",
        createdAt: "2026-12-20T03:00:00.000Z",
      },
      {
        id: "41000000-0000-4000-8000-000000000008",
        stepLevel: 1,
        actorName: "Supervisor Gudang",
        actorRoleLabel: "Supervisor / Lead",
        action: "approve",
        note: "Shift sudah diatur dengan operator cadangan.",
        createdAt: "2026-12-20T06:20:00.000Z",
      },
      {
        id: "41000000-0000-4000-8000-000000000009",
        stepLevel: 2,
        actorName: "Staf HR & GA",
        actorRoleLabel: "HR & GA",
        action: "approve",
        note: "Saldo cuti tahunan mencukupi. Disetujui final.",
        createdAt: "2026-12-21T02:15:00.000Z",
      },
    ],
    createdAt: "2026-12-20T03:00:00.000Z",
    updatedAt: "2026-12-21T02:15:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000007",
    requestNo: "CUTI/2026/0003",
    type: "leave",
    requesterId: EMP_KRY004_ID,
    requesterNik: "KRY004",
    requesterName: "Hendra Wijaya",
    departmentId: DEPT_FIN_ID,
    departmentName: "Finance & Accounting",
    currentLeadId: EMP_SPV003_ID,
    currentLeadName: "Rina Kartika",
    status: "pending_hr",
    submittedAt: "2026-12-24T04:00:00.000Z",
    leadWarningAt: "2026-12-25T04:00:00.000Z",
    leadDeadlineAt: "2026-12-26T04:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "leave",
      leaveSubtype: "sakit",
      startDate: "2026-12-24",
      endDate: "2026-12-26",
      durationDays: 3,
      reason: "Pemulihan pasca perawatan medis rawat jalan.",
    },
    attachmentFileName: "surat-dokter-klinik.pdf",
    attachmentSizeBytes: 340_120,
    rejectReason: null,
    approvalHistory: [
      {
        id: "41000000-0000-4000-8000-000000000010",
        stepLevel: 1,
        actorName: "Hendra Wijaya",
        actorRoleLabel: "Karyawan",
        action: "submit",
        note: "Pengajuan dikirim ke atasan langsung.",
        createdAt: "2026-12-24T04:00:00.000Z",
      },
      {
        id: "41000000-0000-4000-8000-000000000011",
        stepLevel: 1,
        actorName: "Rina Kartika",
        actorRoleLabel: "Supervisor / Lead",
        action: "approve",
        note: "Rekonsiliasi harian sementara di-backup staf AP.",
        createdAt: "2026-12-24T07:10:00.000Z",
      },
    ],
    createdAt: "2026-12-24T04:00:00.000Z",
    updatedAt: "2026-12-24T07:10:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000008",
    requestNo: "SPL/2026/0002",
    type: "overtime",
    requesterId: EMP_KRY001_ID,
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "rejected",
    submittedAt: "2026-12-15T04:00:00.000Z",
    leadWarningAt: "2026-12-15T07:00:00.000Z",
    leadDeadlineAt: "2026-12-15T10:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-12-14",
      startTime: "17:00",
      endTime: "19:00",
      durationHours: 2,
      workDescription: "Merapikan palet kosong di area unloading.",
      contractTypeSnapshot: "pkwtt",
      estimatedHourlyRate: 35000,
      estimatedOvertimePay: 70000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason:
      "Pekerjaan tersebut termasuk jadwal shift harian dan belum ada instruksi SPL sebelum pelaksanaan.",
    approvalHistory: [
      {
        id: "41000000-0000-4000-8000-000000000012",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Karyawan",
        action: "submit",
        note: "SPL aktual dikirim.",
        createdAt: "2026-12-15T04:00:00.000Z",
      },
      {
        id: "41000000-0000-4000-8000-000000000013",
        stepLevel: 1,
        actorName: "Supervisor Gudang",
        actorRoleLabel: "Supervisor / Lead",
        action: "reject",
        note: "Belum ada instruksi SPL sebelum pelaksanaan.",
        createdAt: "2026-12-15T06:45:00.000Z",
      },
    ],
    createdAt: "2026-12-15T04:00:00.000Z",
    updatedAt: "2026-12-15T06:45:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000009",
    requestNo: "SPL/2026/0003",
    type: "overtime",
    requesterId: EMP_KRY001_ID,
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-12-18T03:00:00.000Z",
    leadWarningAt: "2026-12-18T06:00:00.000Z",
    leadDeadlineAt: "2026-12-18T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-12-18",
      startTime: "17:00",
      endTime: "20:00",
      durationHours: 3,
      workDescription:
        "Bongkar muat pengiriman kontainer bahan baku prioritas akhir tahun.",
      contractTypeSnapshot: "pkwtt",
      estimatedHourlyRate: 35000,
      estimatedOvertimePay: 105000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [
      {
        id: "41000000-0000-4000-8000-000000000014",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Karyawan",
        action: "submit",
        note: "SPL aktual dikirim ke atasan langsung.",
        createdAt: "2026-12-18T03:00:00.000Z",
      },
      {
        id: "41000000-0000-4000-8000-000000000015",
        stepLevel: 1,
        actorName: "Supervisor Gudang",
        actorRoleLabel: "Supervisor / Lead",
        action: "approve",
        note: "Sesuai jadwal bongkar muat kontainer.",
        createdAt: "2026-12-18T04:15:00.000Z",
      },
      {
        id: "41000000-0000-4000-8000-000000000016",
        stepLevel: 2,
        actorName: "Staf HR & GA",
        actorRoleLabel: "HR & GA",
        action: "approve",
        note: "Disetujui final untuk rekap lembur periode Desember 2026.",
        createdAt: "2026-12-18T07:00:00.000Z",
      },
    ],
    createdAt: "2026-12-18T03:00:00.000Z",
    updatedAt: "2026-12-18T07:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000010",
    requestNo: "SPL/2026/0004",
    type: "overtime",
    requesterId: EMP_HL001_ID,
    requesterNik: "HL001",
    requesterName: "Joko Susilo",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-12-22T03:00:00.000Z",
    leadWarningAt: "2026-12-22T06:00:00.000Z",
    leadDeadlineAt: "2026-12-22T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-12-22",
      startTime: "17:00",
      endTime: "20:00",
      durationHours: 3,
      workDescription:
        "Bongkar muat kiriman bahan kemasan malam untuk shift pagi.",
      contractTypeSnapshot: "harian_lepas",
      estimatedHourlyRate: 20000,
      estimatedOvertimePay: 60000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [
      {
        id: "41000000-0000-4000-8000-000000000017",
        stepLevel: 1,
        actorName: "Joko Susilo",
        actorRoleLabel: "Karyawan",
        action: "submit",
        note: "SPL aktual dikirim ke atasan langsung.",
        createdAt: "2026-12-22T03:00:00.000Z",
      },
      {
        id: "41000000-0000-4000-8000-000000000018",
        stepLevel: 1,
        actorName: "Supervisor Gudang",
        actorRoleLabel: "Supervisor / Lead",
        action: "approve",
        note: "Sesuai kebutuhan bongkar muat gudang.",
        createdAt: "2026-12-22T05:00:00.000Z",
      },
      {
        id: "41000000-0000-4000-8000-000000000019",
        stepLevel: 2,
        actorName: "Staf HR & GA",
        actorRoleLabel: "HR & GA",
        action: "approve",
        note: "Disetujui final dengan tarif lembur Harian Lepas.",
        createdAt: "2026-12-22T08:00:00.000Z",
      },
    ],
    createdAt: "2026-12-22T03:00:00.000Z",
    updatedAt: "2026-12-22T08:00:00.000Z",
  },
  // Tambahan Desember 2026 lintas departemen (OPS, IT, FIN, HRGA, WH) untuk visualisasi analitik
  {
    id: "40000000-0000-4000-8000-000000000011",
    requestNo: "SPL/2026/0005",
    type: "overtime",
    requesterId: EMP_KRY005_ID,
    requesterNik: "KRY005",
    requesterName: "Agus Setiawan",
    departmentId: DEPT_OPS_ID,
    departmentName: "Operations",
    currentLeadId: EMP_SPV002_ID,
    currentLeadName: "Budi Santoso",
    status: "approved",
    submittedAt: "2026-12-19T03:00:00.000Z",
    leadWarningAt: "2026-12-19T06:00:00.000Z",
    leadDeadlineAt: "2026-12-19T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-12-19",
      startTime: "17:00",
      endTime: "21:30",
      durationHours: 4.5,
      workDescription: "Instalasi & kalibrasi jalur konveyor distribusi akhir tahun.",
      contractTypeSnapshot: "pkwtt",
      estimatedHourlyRate: 35000,
      estimatedOvertimePay: 157500,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-12-19T03:00:00.000Z",
    updatedAt: "2026-12-19T08:30:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000012",
    requestNo: "SPL/2026/0006",
    type: "overtime",
    requesterId: EMP_HL002_ID,
    requesterNik: "HL002",
    requesterName: "Slamet Riyadi",
    departmentId: DEPT_OPS_ID,
    departmentName: "Operations",
    currentLeadId: EMP_SPV002_ID,
    currentLeadName: "Budi Santoso",
    status: "pending_hr",
    submittedAt: "2026-12-27T04:00:00.000Z",
    leadWarningAt: "2026-12-27T07:00:00.000Z",
    leadDeadlineAt: "2026-12-27T10:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-12-27",
      startTime: "17:00",
      endTime: "21:00",
      durationHours: 4,
      workDescription: "Pengawalan armada tambahan ekspedisi rute Cikarang.",
      contractTypeSnapshot: "harian_lepas",
      estimatedHourlyRate: 20000,
      estimatedOvertimePay: 80000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-12-27T04:00:00.000Z",
    updatedAt: "2026-12-27T06:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000013",
    requestNo: "SPL/2026/0007",
    type: "overtime",
    requesterId: EMP_KRY002_ID,
    requesterNik: "KRY002",
    requesterName: "Dimas Pratama",
    departmentId: DEPT_IT_ID,
    departmentName: "Information Technology",
    currentLeadId: EMP_ADM001_ID,
    currentLeadName: "Admin Sistem SERAK",
    status: "approved",
    submittedAt: "2026-12-21T04:00:00.000Z",
    leadWarningAt: "2026-12-21T07:00:00.000Z",
    leadDeadlineAt: "2026-12-21T10:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "rencana",
      date: "2026-12-21",
      startTime: "18:00",
      endTime: "23:30",
      durationHours: 5.5,
      workDescription: "Maintenance switch jaringan gudang & backup server ERP tutup tahun.",
      contractTypeSnapshot: "pkwtt",
      estimatedHourlyRate: 35000,
      estimatedOvertimePay: 192500,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-12-21T04:00:00.000Z",
    updatedAt: "2026-12-21T09:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000014",
    requestNo: "SPL/2026/0008",
    type: "overtime",
    requesterId: EMP_KRY004_ID,
    requesterNik: "KRY004",
    requesterName: "Hendra Wijaya",
    departmentId: DEPT_FIN_ID,
    departmentName: "Finance & Accounting",
    currentLeadId: EMP_SPV003_ID,
    currentLeadName: "Rina Kartika",
    status: "approved",
    submittedAt: "2026-12-23T04:00:00.000Z",
    leadWarningAt: "2026-12-23T07:00:00.000Z",
    leadDeadlineAt: "2026-12-23T10:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-12-23",
      startTime: "17:30",
      endTime: "21:30",
      durationHours: 4,
      workDescription: "Rekonsiliasi invoice vendor logistik penutupan buku Q4.",
      contractTypeSnapshot: "pkwtt",
      estimatedHourlyRate: 35000,
      estimatedOvertimePay: 140000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-12-23T04:00:00.000Z",
    updatedAt: "2026-12-23T09:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000015",
    requestNo: "SPL/2026/0009",
    type: "overtime",
    requesterId: EMP_KRY003_ID,
    requesterNik: "KRY003",
    requesterName: "Siti Nurhaliza",
    departmentId: DEPT_HRGA_ID,
    departmentName: "Human Resources & General Affairs",
    currentLeadId: EMP_HRG001_ID,
    currentLeadName: "Staf HR & GA",
    status: "approved",
    submittedAt: "2026-12-28T03:00:00.000Z",
    leadWarningAt: "2026-12-28T06:00:00.000Z",
    leadDeadlineAt: "2026-12-28T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-12-28",
      startTime: "17:00",
      endTime: "19:30",
      durationHours: 2.5,
      workDescription: "Finalisasi rekap kehadiran & dokumen audit inventaris GA.",
      contractTypeSnapshot: "pkwtt",
      estimatedHourlyRate: 35000,
      estimatedOvertimePay: 87500,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-12-28T03:00:00.000Z",
    updatedAt: "2026-12-28T08:00:00.000Z",
  },
  // Riwayat 5 periode cut-off sebelumnya (Juli - November 2026) untuk grafik Tren 6 Periode
  {
    id: "40000000-0000-4000-8000-000000000016",
    requestNo: "CUTI/2026/0010",
    type: "leave",
    requesterId: EMP_SPV001_ID,
    requesterNik: "SPV001",
    requesterName: "Supervisor Gudang",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-07-10T03:00:00.000Z",
    leadWarningAt: "2026-07-11T03:00:00.000Z",
    leadDeadlineAt: "2026-07-12T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "leave",
      leaveSubtype: "tahunan",
      startDate: "2026-07-15",
      endDate: "2026-07-16",
      durationDays: 2,
      reason: "Acara wisuda keluarga.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-07-10T03:00:00.000Z",
    updatedAt: "2026-07-11T04:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000017",
    requestNo: "SPL/2026/0010",
    type: "overtime",
    requesterId: EMP_KRY007_ID,
    requesterNik: "KRY007",
    requesterName: "Fajar Ramadhan",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-07-21T03:00:00.000Z",
    leadWarningAt: "2026-07-21T06:00:00.000Z",
    leadDeadlineAt: "2026-07-21T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-07-21",
      startTime: "17:00",
      endTime: "20:00",
      durationHours: 3,
      workDescription: "Penataan ulang zona rak penerimaan barang semester 2.",
      contractTypeSnapshot: "pkwt",
      estimatedHourlyRate: 28000,
      estimatedOvertimePay: 84000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-07-21T03:00:00.000Z",
    updatedAt: "2026-07-21T08:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000018",
    requestNo: "IZIN/2026/0010",
    type: "permit",
    requesterId: EMP_KRY005_ID,
    requesterNik: "KRY005",
    requesterName: "Agus Setiawan",
    departmentId: DEPT_OPS_ID,
    departmentName: "Operations",
    currentLeadId: EMP_SPV002_ID,
    currentLeadName: "Budi Santoso",
    status: "approved",
    submittedAt: "2026-07-24T02:00:00.000Z",
    leadWarningAt: "2026-07-24T04:00:00.000Z",
    leadDeadlineAt: "2026-07-24T06:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "permit",
      permitCategory: "sakit_singkat",
      date: "2026-07-24",
      startTime: "14:00",
      endTime: "17:00",
      reason: "Pemeriksaan klinik karena pusing ringan.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-07-24T02:00:00.000Z",
    updatedAt: "2026-07-24T05:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000019",
    requestNo: "IZIN/2026/0011",
    type: "permit",
    requesterId: EMP_KRY007_ID,
    requesterNik: "KRY007",
    requesterName: "Fajar Ramadhan",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-08-08T02:00:00.000Z",
    leadWarningAt: "2026-08-08T04:00:00.000Z",
    leadDeadlineAt: "2026-08-08T06:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "permit",
      permitCategory: "datang_terlambat",
      date: "2026-08-08",
      startTime: "08:00",
      endTime: "09:30",
      reason: "Pengurusan KTP elektronik di kecamatan.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-08-08T02:00:00.000Z",
    updatedAt: "2026-08-08T05:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000020",
    requestNo: "SPL/2026/0011",
    type: "overtime",
    requesterId: EMP_HL001_ID,
    requesterNik: "HL001",
    requesterName: "Joko Susilo",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-08-14T03:00:00.000Z",
    leadWarningAt: "2026-08-14T06:00:00.000Z",
    leadDeadlineAt: "2026-08-14T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-08-14",
      startTime: "17:00",
      endTime: "20:00",
      durationHours: 3,
      workDescription: "Bongkar muat kiriman karton kemasan gudang A.",
      contractTypeSnapshot: "harian_lepas",
      estimatedHourlyRate: 20000,
      estimatedOvertimePay: 60000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-08-14T03:00:00.000Z",
    updatedAt: "2026-08-14T08:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000021",
    requestNo: "ABS/2026/0010",
    type: "attendance_fix",
    requesterId: EMP_KRY002_ID,
    requesterNik: "KRY002",
    requesterName: "Dimas Pratama",
    departmentId: DEPT_IT_ID,
    departmentName: "Information Technology",
    currentLeadId: EMP_ADM001_ID,
    currentLeadName: "Admin Sistem SERAK",
    status: "approved",
    submittedAt: "2026-08-19T03:00:00.000Z",
    leadWarningAt: "2026-08-19T15:00:00.000Z",
    leadDeadlineAt: "2026-08-20T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "attendance_fix",
      issueCategory: "dinas_luar",
      date: "2026-08-19",
      expectedClockIn: "08:00",
      expectedClockOut: "17:15",
      reason: "Instalasi router jaringan di gudang transit Bekasi.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-08-19T03:00:00.000Z",
    updatedAt: "2026-08-19T09:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000022",
    requestNo: "CUTI/2026/0011",
    type: "leave",
    requesterId: EMP_KRY003_ID,
    requesterNik: "KRY003",
    requesterName: "Siti Nurhaliza",
    departmentId: DEPT_HRGA_ID,
    departmentName: "Human Resources & General Affairs",
    currentLeadId: EMP_HRG001_ID,
    currentLeadName: "Staf HR & GA",
    status: "approved",
    submittedAt: "2026-08-25T03:00:00.000Z",
    leadWarningAt: "2026-08-26T03:00:00.000Z",
    leadDeadlineAt: "2026-08-27T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "leave",
      leaveSubtype: "tahunan",
      startDate: "2026-08-27",
      endDate: "2026-08-28",
      durationDays: 2,
      reason: "Cuti tahunan terjadwal.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-08-25T03:00:00.000Z",
    updatedAt: "2026-08-26T05:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000023",
    requestNo: "CUTI/2026/0012",
    type: "leave",
    requesterId: EMP_KRY007_ID,
    requesterNik: "KRY007",
    requesterName: "Fajar Ramadhan",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-09-07T03:00:00.000Z",
    leadWarningAt: "2026-09-08T03:00:00.000Z",
    leadDeadlineAt: "2026-09-09T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "leave",
      leaveSubtype: "sakit",
      startDate: "2026-09-07",
      endDate: "2026-09-08",
      durationDays: 2,
      reason: "Demam flu disertai surat istirahat dokter.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-09-07T03:00:00.000Z",
    updatedAt: "2026-09-08T05:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000024",
    requestNo: "SPL/2026/0012",
    type: "overtime",
    requesterId: EMP_SPV001_ID,
    requesterNik: "SPV001",
    requesterName: "Supervisor Gudang",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-09-16T03:00:00.000Z",
    leadWarningAt: "2026-09-16T06:00:00.000Z",
    leadDeadlineAt: "2026-09-16T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-09-16",
      startTime: "17:00",
      endTime: "20:30",
      durationHours: 3.5,
      workDescription: "Supervisi cycle count triwulan III.",
      contractTypeSnapshot: "pkwtt",
      estimatedHourlyRate: 35000,
      estimatedOvertimePay: 122500,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-09-16T03:00:00.000Z",
    updatedAt: "2026-09-16T08:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000025",
    requestNo: "SPL/2026/0013",
    type: "overtime",
    requesterId: EMP_KRY005_ID,
    requesterNik: "KRY005",
    requesterName: "Agus Setiawan",
    departmentId: DEPT_OPS_ID,
    departmentName: "Operations",
    currentLeadId: EMP_SPV002_ID,
    currentLeadName: "Budi Santoso",
    status: "approved",
    submittedAt: "2026-09-20T03:00:00.000Z",
    leadWarningAt: "2026-09-20T06:00:00.000Z",
    leadDeadlineAt: "2026-09-20T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-09-20",
      startTime: "17:00",
      endTime: "20:00",
      durationHours: 3,
      workDescription: "Perbaikan preventif genset area produksi.",
      contractTypeSnapshot: "pkwtt",
      estimatedHourlyRate: 35000,
      estimatedOvertimePay: 105000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-09-20T03:00:00.000Z",
    updatedAt: "2026-09-20T08:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000026",
    requestNo: "IZIN/2026/0012",
    type: "permit",
    requesterId: EMP_KRY004_ID,
    requesterNik: "KRY004",
    requesterName: "Hendra Wijaya",
    departmentId: DEPT_FIN_ID,
    departmentName: "Finance & Accounting",
    currentLeadId: EMP_SPV003_ID,
    currentLeadName: "Rina Kartika",
    status: "approved",
    submittedAt: "2026-09-23T02:00:00.000Z",
    leadWarningAt: "2026-09-23T04:00:00.000Z",
    leadDeadlineAt: "2026-09-23T06:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "permit",
      permitCategory: "urusan_pribadi",
      date: "2026-09-23",
      startTime: "08:00",
      endTime: "10:00",
      reason: "Verifikasi dokumen pajak kendaraan operasional.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-09-23T02:00:00.000Z",
    updatedAt: "2026-09-23T05:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000027",
    requestNo: "ABS/2026/0011",
    type: "attendance_fix",
    requesterId: EMP_HL001_ID,
    requesterNik: "HL001",
    requesterName: "Joko Susilo",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-09-25T03:00:00.000Z",
    leadWarningAt: "2026-09-25T15:00:00.000Z",
    leadDeadlineAt: "2026-09-26T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "attendance_fix",
      issueCategory: "lupa_tap_pulang",
      date: "2026-09-24",
      expectedClockIn: "07:50",
      expectedClockOut: "17:05",
      reason: "Keluar melalui gerbang loading dock bersama armada.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-09-25T03:00:00.000Z",
    updatedAt: "2026-09-25T08:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000028",
    requestNo: "SPL/2026/0014",
    type: "overtime",
    requesterId: EMP_KRY007_ID,
    requesterNik: "KRY007",
    requesterName: "Fajar Ramadhan",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-10-09T03:00:00.000Z",
    leadWarningAt: "2026-10-09T06:00:00.000Z",
    leadDeadlineAt: "2026-10-09T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-10-09",
      startTime: "17:00",
      endTime: "20:00",
      durationHours: 3,
      workDescription: "Penerimaan kontainer impor bahan baku Oktober.",
      contractTypeSnapshot: "pkwt",
      estimatedHourlyRate: 28000,
      estimatedOvertimePay: 84000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-10-09T03:00:00.000Z",
    updatedAt: "2026-10-09T08:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000029",
    requestNo: "IZIN/2026/0013",
    type: "permit",
    requesterId: EMP_HL001_ID,
    requesterNik: "HL001",
    requesterName: "Joko Susilo",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-10-14T02:00:00.000Z",
    leadWarningAt: "2026-10-14T04:00:00.000Z",
    leadDeadlineAt: "2026-10-14T06:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "permit",
      permitCategory: "pulang_cepat",
      date: "2026-10-14",
      startTime: "15:00",
      endTime: "17:00",
      reason: "Mendampingi anak imunisasi di puskesmas.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-10-14T02:00:00.000Z",
    updatedAt: "2026-10-14T05:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000030",
    requestNo: "CUTI/2026/0013",
    type: "leave",
    requesterId: EMP_KRY002_ID,
    requesterNik: "KRY002",
    requesterName: "Dimas Pratama",
    departmentId: DEPT_IT_ID,
    departmentName: "Information Technology",
    currentLeadId: EMP_ADM001_ID,
    currentLeadName: "Admin Sistem SERAK",
    status: "approved",
    submittedAt: "2026-10-18T03:00:00.000Z",
    leadWarningAt: "2026-10-19T03:00:00.000Z",
    leadDeadlineAt: "2026-10-20T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "leave",
      leaveSubtype: "tahunan",
      startDate: "2026-10-21",
      endDate: "2026-10-23",
      durationDays: 3,
      reason: "Perjalanan keluarga luar kota.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-10-18T03:00:00.000Z",
    updatedAt: "2026-10-19T06:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000031",
    requestNo: "SPL/2026/0015",
    type: "overtime",
    requesterId: EMP_KRY005_ID,
    requesterNik: "KRY005",
    requesterName: "Agus Setiawan",
    departmentId: DEPT_OPS_ID,
    departmentName: "Operations",
    currentLeadId: EMP_SPV002_ID,
    currentLeadName: "Budi Santoso",
    status: "approved",
    submittedAt: "2026-10-24T03:00:00.000Z",
    leadWarningAt: "2026-10-24T06:00:00.000Z",
    leadDeadlineAt: "2026-10-24T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-10-24",
      startTime: "17:00",
      endTime: "21:00",
      durationHours: 4,
      workDescription: "Penanganan lonjakan order distribusi akhir bulan.",
      contractTypeSnapshot: "pkwtt",
      estimatedHourlyRate: 35000,
      estimatedOvertimePay: 140000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-10-24T03:00:00.000Z",
    updatedAt: "2026-10-24T08:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000032",
    requestNo: "ABS/2026/0012",
    type: "attendance_fix",
    requesterId: EMP_KRY004_ID,
    requesterNik: "KRY004",
    requesterName: "Hendra Wijaya",
    departmentId: DEPT_FIN_ID,
    departmentName: "Finance & Accounting",
    currentLeadId: EMP_SPV003_ID,
    currentLeadName: "Rina Kartika",
    status: "approved",
    submittedAt: "2026-10-27T03:00:00.000Z",
    leadWarningAt: "2026-10-27T15:00:00.000Z",
    leadDeadlineAt: "2026-10-28T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "attendance_fix",
      issueCategory: "lupa_tap_masuk",
      date: "2026-10-27",
      expectedClockIn: "07:58",
      expectedClockOut: "17:04",
      reason: "Langsung menuju ruang rapat audit pagi bersama direksi.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-10-27T03:00:00.000Z",
    updatedAt: "2026-10-27T09:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000033",
    requestNo: "CUTI/2026/0014",
    type: "leave",
    requesterId: EMP_SPV001_ID,
    requesterNik: "SPV001",
    requesterName: "Supervisor Gudang",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-11-05T03:00:00.000Z",
    leadWarningAt: "2026-11-06T03:00:00.000Z",
    leadDeadlineAt: "2026-11-07T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "leave",
      leaveSubtype: "tahunan",
      startDate: "2026-11-09",
      endDate: "2026-11-09",
      durationDays: 1,
      reason: "Urusan keluarga di luar kota.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-11-05T03:00:00.000Z",
    updatedAt: "2026-11-06T05:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000034",
    requestNo: "SPL/2026/0016",
    type: "overtime",
    requesterId: EMP_KRY007_ID,
    requesterNik: "KRY007",
    requesterName: "Fajar Ramadhan",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-11-12T03:00:00.000Z",
    leadWarningAt: "2026-11-12T06:00:00.000Z",
    leadDeadlineAt: "2026-11-12T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-11-12",
      startTime: "17:00",
      endTime: "21:00",
      durationHours: 4,
      workDescription: "Persiapan buffer stok puncak pengiriman akhir tahun.",
      contractTypeSnapshot: "pkwt",
      estimatedHourlyRate: 28000,
      estimatedOvertimePay: 112000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-11-12T03:00:00.000Z",
    updatedAt: "2026-11-12T08:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000035",
    requestNo: "SPL/2026/0017",
    type: "overtime",
    requesterId: EMP_HL002_ID,
    requesterNik: "HL002",
    requesterName: "Slamet Riyadi",
    departmentId: DEPT_OPS_ID,
    departmentName: "Operations",
    currentLeadId: EMP_SPV002_ID,
    currentLeadName: "Budi Santoso",
    status: "approved",
    submittedAt: "2026-11-17T03:00:00.000Z",
    leadWarningAt: "2026-11-17T06:00:00.000Z",
    leadDeadlineAt: "2026-11-17T09:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-11-17",
      startTime: "17:00",
      endTime: "20:00",
      durationHours: 3,
      workDescription: "Loading armada malam pengiriman regional Jawa Barat.",
      contractTypeSnapshot: "harian_lepas",
      estimatedHourlyRate: 20000,
      estimatedOvertimePay: 60000,
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-11-17T03:00:00.000Z",
    updatedAt: "2026-11-17T08:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000036",
    requestNo: "IZIN/2026/0014",
    type: "permit",
    requesterId: EMP_KRY003_ID,
    requesterNik: "KRY003",
    requesterName: "Siti Nurhaliza",
    departmentId: DEPT_HRGA_ID,
    departmentName: "Human Resources & General Affairs",
    currentLeadId: EMP_HRG001_ID,
    currentLeadName: "Staf HR & GA",
    status: "approved",
    submittedAt: "2026-11-20T02:00:00.000Z",
    leadWarningAt: "2026-11-20T04:00:00.000Z",
    leadDeadlineAt: "2026-11-20T06:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "permit",
      permitCategory: "urusan_pribadi",
      date: "2026-11-20",
      startTime: "08:00",
      endTime: "10:00",
      reason: "Pelaporan dokumen BPJS Ketenagakerjaan cabang.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-11-20T02:00:00.000Z",
    updatedAt: "2026-11-20T05:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000037",
    requestNo: "ABS/2026/0013",
    type: "attendance_fix",
    requesterId: EMP_KRY007_ID,
    requesterNik: "KRY007",
    requesterName: "Fajar Ramadhan",
    departmentId: DEPT_WH_ID,
    departmentName: "Warehouse & Logistics",
    currentLeadId: EMP_SPV001_ID,
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-11-24T03:00:00.000Z",
    leadWarningAt: "2026-11-24T15:00:00.000Z",
    leadDeadlineAt: "2026-11-25T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "attendance_fix",
      issueCategory: "kendala_mesin_absen",
      date: "2026-11-24",
      expectedClockIn: "07:56",
      expectedClockOut: "17:01",
      reason: "Pemadaman listrik sementara di pos sekuriti gudang.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-11-24T03:00:00.000Z",
    updatedAt: "2026-11-24T08:00:00.000Z",
  },
  {
    id: "40000000-0000-4000-8000-000000000038",
    requestNo: "CUTI/2026/0015",
    type: "leave",
    requesterId: EMP_SPV002_ID,
    requesterNik: "SPV002",
    requesterName: "Budi Santoso",
    departmentId: DEPT_OPS_ID,
    departmentName: "Operations",
    currentLeadId: EMP_HRG001_ID,
    currentLeadName: "Staf HR & GA",
    status: "approved",
    submittedAt: "2026-11-26T03:00:00.000Z",
    leadWarningAt: "2026-11-27T03:00:00.000Z",
    leadDeadlineAt: "2026-11-28T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "leave",
      leaveSubtype: "tahunan",
      startDate: "2026-11-27",
      endDate: "2026-11-28",
      durationDays: 2,
      reason: "Istirahat tahunan pasca audit ISO.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [],
    createdAt: "2026-11-26T03:00:00.000Z",
    updatedAt: "2026-11-27T05:00:00.000Z",
  },
];

export const DEMO_APPROVER_DELEGATIONS: readonly ApproverDelegationRecord[] = [
  {
    id: "42000000-0000-4000-8000-000000000001",
    leadId: EMP_SPV001_ID,
    leadNik: "SPV001",
    leadName: "Supervisor Gudang",
    delegateId: EMP_SPV002_ID,
    delegateNik: "SPV002",
    delegateName: "Budi Santoso",
    departmentName: "Operations (OPS)",
    startDate: "2026-12-25",
    endDate: "2027-12-31",
    reason: "Dinas luar koordinasi audit stok opname cabang",
    isActive: true,
    createdBy: EMP_SPV001_ID,
    revokedAt: null,
    createdAt: "2026-12-25T04:00:00.000Z",
  },
];

export const DEMO_APPROVAL_RULES: readonly ApprovalRuleRecord[] =
  DEFAULT_APPROVAL_RULES.map((rule, idx) => ({
    id: `43000000-0000-4000-8000-00000000000${idx + 1}`,
    requestType: rule.requestType,
    warningAfterMinutes: rule.warningAfterMinutes,
    escalateAfterMinutes: rule.escalateAfterMinutes,
    escalationHours: Math.max(
      1,
      Math.min(720, Math.round(rule.escalateAfterMinutes / 60)),
    ),
    isActive: true,
  }));

// ============================================================================
// 5. TIKET DIVISI
// ============================================================================

export interface DemoTicketFixture extends TicketItem {
  sourceDepartmentId: string;
}

export const DEMO_TICKETS: readonly DemoTicketFixture[] = [
  {
    id: "50000000-0000-4000-8000-000000000001",
    ticketNo: "TKT/2026/0001",
    reporterId: EMP_KRY001_ID,
    reporterNik: "KRY001",
    reporterName: "Operator Gudang",
    sourceDepartmentId: DEPT_WH_ID,
    sourceDepartmentCode: "WH",
    sourceDepartmentName: "Warehouse & Logistics",
    targetDepartmentId: DEPT_IT_ID,
    targetDepartmentCode: "IT",
    targetDepartmentName: "Information Technology",
    assigneeId: EMP_KRY002_ID,
    assigneeNik: "KRY002",
    assigneeName: "Dimas Pratama",
    category: "Jaringan & Perangkat IT",
    priority: "urgent",
    status: "in_progress",
    title: "Access point Wi-Fi Gudang B terputus total",
    description:
      "Sejak pukul 07:30 WIB, 3 scanner barcode di rak C dan D gagal sinkron ke sistem karena sinyal Wi-Fi Gudang B tidak muncul.",
    attachmentFileName: "indikator-ap-gudang-b.jpg",
    attachmentSizeBytes: 945_000,
    erpRefNumber: null,
    slaDueAt: "2026-12-29T10:45:00.000Z",
    resolvedAt: null,
    closedAt: null,
    comments: [
      {
        id: "51000000-0000-4000-8000-000000000001",
        ticketId: "50000000-0000-4000-8000-000000000001",
        authorId: EMP_KRY002_ID,
        authorNik: "KRY002",
        authorName: "Dimas Pratama",
        authorDepartmentCode: "IT",
        body: "Sedang pengecekan port PoE switch utama di panel ruang server gudang. Estimasi selesai 45 menit.",
        attachmentFileName: null,
        attachmentSizeBytes: null,
        createdAt: "2026-12-29T07:20:00.000Z",
      },
      {
        id: "51000000-0000-4000-8000-000000000002",
        ticketId: "50000000-0000-4000-8000-000000000001",
        authorId: EMP_KRY001_ID,
        authorNik: "KRY001",
        authorName: "Operator Gudang",
        authorDepartmentCode: "WH",
        body: "Terima kasih, sementara kami catat manual nomor palet sampai Wi-Fi normal kembali.",
        attachmentFileName: null,
        attachmentSizeBytes: null,
        createdAt: "2026-12-29T07:40:00.000Z",
      },
    ],
    createdAt: "2026-12-29T06:45:00.000Z",
    updatedAt: "2026-12-29T07:40:00.000Z",
  },
  {
    id: "50000000-0000-4000-8000-000000000002",
    ticketNo: "TKT/2026/0002",
    reporterId: EMP_SPV001_ID,
    reporterNik: "SPV001",
    reporterName: "Supervisor Gudang",
    sourceDepartmentId: DEPT_WH_ID,
    sourceDepartmentCode: "WH",
    sourceDepartmentName: "Warehouse & Logistics",
    targetDepartmentId: DEPT_HRGA_ID,
    targetDepartmentCode: "HRGA",
    targetDepartmentName: "Human Resources & General Affairs",
    assigneeId: EMP_HRG001_ID,
    assigneeNik: "HRG001",
    assigneeName: "Staf HR & GA",
    category: "Perbaikan Fasilitas / GA",
    priority: "high",
    status: "waiting",
    title: "Pintu rolling door dermaga 1 macet separuh",
    description:
      "Motor pengangkat rolling door dermaga 1 bunyi kasar dan berhenti di ketinggian 1.5 meter sehingga truk box tidak bisa sandar.",
    attachmentFileName: "rolling-door-dermaga1.jpg",
    attachmentSizeBytes: 1_510_000,
    erpRefNumber: "PR/GA/2026/0312",
    slaDueAt: "2026-12-28T09:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    comments: [
      {
        id: "51000000-0000-4000-8000-000000000003",
        ticketId: "50000000-0000-4000-8000-000000000002",
        authorId: EMP_HRG001_ID,
        authorNik: "HRG001",
        authorName: "Staf HR & GA",
        authorDepartmentCode: "HRGA",
        body: "Purchase Requisition sparepart rantai penggerak sudah dibuat di ERP (PR/GA/2026/0312). Menunggu kedatangan teknisi vendor.",
        attachmentFileName: "estimasi-vendor-pintu.pdf",
        attachmentSizeBytes: 318_000,
        createdAt: "2026-12-28T05:00:00.000Z",
      },
    ],
    createdAt: "2026-12-27T09:00:00.000Z",
    updatedAt: "2026-12-28T05:00:00.000Z",
  },
  {
    id: "50000000-0000-4000-8000-000000000003",
    ticketNo: "TKT/2026/0003",
    reporterId: EMP_KRY007_ID,
    reporterNik: "KRY007",
    reporterName: "Fajar Ramadhan",
    sourceDepartmentId: DEPT_WH_ID,
    sourceDepartmentCode: "WH",
    sourceDepartmentName: "Warehouse & Logistics",
    targetDepartmentId: DEPT_OPS_ID,
    targetDepartmentCode: "OPS",
    targetDepartmentName: "Operations",
    assigneeId: EMP_SPV002_ID,
    assigneeNik: "SPV002",
    assigneeName: "Budi Santoso",
    category: "Selisih Stok / Dokumen ERP",
    priority: "medium",
    status: "open",
    title: "Selisih kuantitas surat jalan bahan kemasan batch 44",
    description:
      "Pada dokumen ERP tercatat 500 roll stretch film, namun hasil terima fisik hanya 485 roll (kurang 15 roll).",
    attachmentFileName: "surat-jalan-batch44.png",
    attachmentSizeBytes: 760_400,
    erpRefNumber: "PO/ERP/2026/0841",
    slaDueAt: "2026-12-31T04:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    comments: [],
    createdAt: "2026-12-28T04:00:00.000Z",
    updatedAt: "2026-12-28T04:00:00.000Z",
  },
  {
    id: "50000000-0000-4000-8000-000000000004",
    ticketNo: "TKT/2026/0004",
    reporterId: EMP_KRY005_ID,
    reporterNik: "KRY005",
    reporterName: "Agus Setiawan",
    sourceDepartmentId: DEPT_OPS_ID,
    sourceDepartmentCode: "OPS",
    sourceDepartmentName: "Operations",
    targetDepartmentId: DEPT_IT_ID,
    targetDepartmentCode: "IT",
    targetDepartmentName: "Information Technology",
    assigneeId: EMP_ADM001_ID,
    assigneeNik: "ADM001",
    assigneeName: "Admin Sistem SERAK",
    linkedAssetId: AST_007_ID,
    linkedAsset: {
      id: AST_007_ID,
      assetCode: "AST-WH-004",
      name: "Label Printer Thermal Gudang B",
      status: "rusak",
      location: "Bengkel Maintenance GA",
    },
    category: "Jaringan & Perangkat IT",
    priority: "medium",
    status: "in_progress",
    title: "Printer label thermal tidak mencetak barcode tajam",
    description:
      "Garis barcode pada label pengiriman sering putus sehingga tidak terbaca oleh scanner kurir.",
    attachmentFileName: "contoh-label-putus.jpg",
    attachmentSizeBytes: 620_000,
    erpRefNumber: "MO/WH/2026/0119",
    slaDueAt: "2026-12-30T08:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    comments: [
      {
        id: "51000000-0000-4000-8000-000000000004",
        ticketId: "50000000-0000-4000-8000-000000000004",
        authorId: EMP_ADM001_ID,
        authorNik: "ADM001",
        authorName: "Admin Sistem SERAK",
        authorDepartmentCode: "IT",
        body: "Printhead sudah dibersihkan dengan alkohol isopropil; sedang uji cetak 20 lembar label.",
        attachmentFileName: null,
        attachmentSizeBytes: null,
        createdAt: "2026-12-28T11:30:00.000Z",
      },
    ],
    createdAt: "2026-12-28T08:00:00.000Z",
    updatedAt: "2026-12-28T11:30:00.000Z",
  },
  {
    id: "50000000-0000-4000-8000-000000000005",
    ticketNo: "TKT/2026/0005",
    reporterId: EMP_KRY004_ID,
    reporterNik: "KRY004",
    reporterName: "Hendra Wijaya",
    sourceDepartmentId: DEPT_FIN_ID,
    sourceDepartmentCode: "FIN",
    sourceDepartmentName: "Finance & Accounting",
    targetDepartmentId: DEPT_IT_ID,
    targetDepartmentCode: "IT",
    targetDepartmentName: "Information Technology",
    assigneeId: EMP_ADM001_ID,
    assigneeNik: "ADM001",
    assigneeName: "Admin Sistem SERAK",
    category: "Selisih Stok / Dokumen ERP",
    priority: "low",
    status: "resolved",
    title: "Sinkronisasi kode cost center FIN pada template CSV",
    description:
      "Mohon pembaruan mapping kode ERP-FIN pada ekspor bulanan departemen keuangan.",
    attachmentFileName: null,
    attachmentSizeBytes: null,
    erpRefNumber: "FIN/ERP/2026/0091",
    slaDueAt: "2026-12-30T02:00:00.000Z",
    resolvedAt: "2026-12-27T15:00:00.000Z",
    closedAt: null,
    comments: [],
    createdAt: "2026-12-26T02:00:00.000Z",
    updatedAt: "2026-12-27T15:00:00.000Z",
  },
  {
    id: "50000000-0000-4000-8000-000000000006",
    ticketNo: "TKT/2026/0006",
    reporterId: EMP_KRY005_ID,
    reporterNik: "KRY005",
    reporterName: "Agus Setiawan",
    sourceDepartmentId: DEPT_OPS_ID,
    sourceDepartmentCode: "OPS",
    sourceDepartmentName: "Operations",
    targetDepartmentId: DEPT_WH_ID,
    targetDepartmentCode: "WH",
    targetDepartmentName: "Warehouse & Logistics",
    assigneeId: EMP_SPV001_ID,
    assigneeNik: "SPV001",
    assigneeName: "Supervisor Gudang",
    category: "Selisih Stok / Dokumen ERP",
    priority: "high",
    status: "open",
    title: "Konfirmasi jadwal pengiriman urgent cabang Bekasi",
    description:
      "Customer meminta pengiriman maju 1 hari; mohon verifikasi kesiapan palet di gudang jadi sebelum pukul 14:00 WIB.",
    attachmentFileName: null,
    attachmentSizeBytes: null,
    erpRefNumber: "SO/ERP/2026/1924",
    slaDueAt: "2026-12-29T13:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    comments: [],
    createdAt: "2026-12-28T13:00:00.000Z",
    updatedAt: "2026-12-28T13:00:00.000Z",
  },
  {
    id: "50000000-0000-4000-8000-000000000007",
    ticketNo: "TKT/2026/0007",
    reporterId: EMP_SPV002_ID,
    reporterNik: "SPV002",
    reporterName: "Budi Santoso",
    sourceDepartmentId: DEPT_OPS_ID,
    sourceDepartmentCode: "OPS",
    sourceDepartmentName: "Operations",
    targetDepartmentId: DEPT_WH_ID,
    targetDepartmentCode: "WH",
    targetDepartmentName: "Warehouse & Logistics",
    assigneeId: EMP_SPV001_ID,
    assigneeNik: "SPV001",
    assigneeName: "Supervisor Gudang",
    category: "Selisih Stok / Dokumen ERP",
    priority: "medium",
    status: "resolved",
    title: "Verifikasi nomor lot palet produk jadi kiriman Surabaya",
    description:
      "Mohon konfirmasi kesesuaian nomor lot fisik dengan picking list ERP sebelum armada berangkat.",
    attachmentFileName: null,
    attachmentSizeBytes: null,
    erpRefNumber: "DO/ERP/2026/4410",
    slaDueAt: "2026-12-22T08:00:00.000Z",
    resolvedAt: "2026-12-21T09:30:00.000Z",
    closedAt: "2026-12-21T11:00:00.000Z",
    comments: [],
    createdAt: "2026-12-20T08:00:00.000Z",
    updatedAt: "2026-12-21T11:00:00.000Z",
  },
  {
    id: "50000000-0000-4000-8000-000000000008",
    ticketNo: "TKT/2026/0008",
    reporterId: EMP_KRY004_ID,
    reporterNik: "KRY004",
    reporterName: "Hendra Wijaya",
    sourceDepartmentId: DEPT_FIN_ID,
    sourceDepartmentCode: "FIN",
    sourceDepartmentName: "Finance & Accounting",
    targetDepartmentId: DEPT_WH_ID,
    targetDepartmentCode: "WH",
    targetDepartmentName: "Warehouse & Logistics",
    assigneeId: EMP_KRY007_ID,
    assigneeNik: "KRY007",
    assigneeName: "Fajar Ramadhan",
    category: "Selisih Stok / Dokumen ERP",
    priority: "medium",
    status: "resolved",
    title: "Lampiran berita acara barang rusak retur distributor",
    description:
      "Tim Finance membutuhkan lampiran BA fisik untuk proses credit note pelanggan.",
    attachmentFileName: null,
    attachmentSizeBytes: null,
    erpRefNumber: "CN/FIN/2026/0218",
    slaDueAt: "2026-12-18T09:00:00.000Z",
    resolvedAt: "2026-12-17T14:20:00.000Z",
    closedAt: "2026-12-17T16:00:00.000Z",
    comments: [],
    createdAt: "2026-12-16T09:00:00.000Z",
    updatedAt: "2026-12-17T16:00:00.000Z",
  },
  {
    id: "50000000-0000-4000-8000-000000000009",
    ticketNo: "TKT/2026/0009",
    reporterId: EMP_SPV001_ID,
    reporterNik: "SPV001",
    reporterName: "Supervisor Gudang",
    sourceDepartmentId: DEPT_WH_ID,
    sourceDepartmentCode: "WH",
    sourceDepartmentName: "Warehouse & Logistics",
    targetDepartmentId: DEPT_FIN_ID,
    targetDepartmentCode: "FIN",
    targetDepartmentName: "Finance & Accounting",
    assigneeId: EMP_SPV003_ID,
    assigneeNik: "SPV003",
    assigneeName: "Rina Kartika",
    category: "Selisih Stok / Dokumen ERP",
    priority: "medium",
    status: "resolved",
    title: "Pembukaan blokir budget pembelian palet plastik Q4",
    description:
      "PR palet plastik tambahan tertahan validasi kode anggaran cost center gudang.",
    attachmentFileName: null,
    attachmentSizeBytes: null,
    erpRefNumber: "PR/WH/2026/0905",
    slaDueAt: "2026-12-19T08:00:00.000Z",
    resolvedAt: "2026-12-18T10:15:00.000Z",
    closedAt: "2026-12-18T11:00:00.000Z",
    comments: [],
    createdAt: "2026-12-17T08:00:00.000Z",
    updatedAt: "2026-12-18T11:00:00.000Z",
  },
  {
    id: "50000000-0000-4000-8000-000000000010",
    ticketNo: "TKT/2026/0010",
    reporterId: EMP_SPV002_ID,
    reporterNik: "SPV002",
    reporterName: "Budi Santoso",
    sourceDepartmentId: DEPT_OPS_ID,
    sourceDepartmentCode: "OPS",
    sourceDepartmentName: "Operations",
    targetDepartmentId: DEPT_FIN_ID,
    targetDepartmentCode: "FIN",
    targetDepartmentName: "Finance & Accounting",
    assigneeId: EMP_KRY004_ID,
    assigneeNik: "KRY004",
    assigneeName: "Hendra Wijaya",
    category: "Selisih Stok / Dokumen ERP",
    priority: "high",
    status: "closed",
    title: "Settlement uang jalan ekspedisi darurat lintas provinsi",
    description:
      "Mohon verifikasi realisasi biaya tol dan BBM armada tambahan rute Semarang.",
    attachmentFileName: null,
    attachmentSizeBytes: null,
    erpRefNumber: "EXP/OPS/2026/0772",
    slaDueAt: "2026-12-23T06:00:00.000Z",
    resolvedAt: "2026-12-22T15:30:00.000Z",
    closedAt: "2026-12-22T16:00:00.000Z",
    comments: [],
    createdAt: "2026-12-22T06:00:00.000Z",
    updatedAt: "2026-12-22T16:00:00.000Z",
  },
  {
    id: "50000000-0000-4000-8000-000000000011",
    ticketNo: "TKT/2026/0011",
    reporterId: EMP_KRY002_ID,
    reporterNik: "KRY002",
    reporterName: "Dimas Pratama",
    sourceDepartmentId: DEPT_IT_ID,
    sourceDepartmentCode: "IT",
    sourceDepartmentName: "Information Technology",
    targetDepartmentId: DEPT_HRGA_ID,
    targetDepartmentCode: "HRGA",
    targetDepartmentName: "Human Resources & General Affairs",
    assigneeId: EMP_KRY003_ID,
    assigneeNik: "KRY003",
    assigneeName: "Siti Nurhaliza",
    category: "Perbaikan Fasilitas / GA",
    priority: "medium",
    status: "resolved",
    title: "Servis berkala AC ruang server lantai 2",
    description:
      "Suhu ruang server naik 2 derajat; mohon penjadwalan pembersihan filter unit indoor.",
    attachmentFileName: null,
    attachmentSizeBytes: null,
    erpRefNumber: "WO/GA/2026/0511",
    slaDueAt: "2026-12-16T08:00:00.000Z",
    resolvedAt: "2026-12-15T13:00:00.000Z",
    closedAt: "2026-12-15T15:00:00.000Z",
    comments: [],
    createdAt: "2026-12-14T08:00:00.000Z",
    updatedAt: "2026-12-15T15:00:00.000Z",
  },
  {
    id: "50000000-0000-4000-8000-000000000012",
    ticketNo: "TKT/2026/0012",
    reporterId: EMP_SPV003_ID,
    reporterNik: "SPV003",
    reporterName: "Rina Kartika",
    sourceDepartmentId: DEPT_FIN_ID,
    sourceDepartmentCode: "FIN",
    sourceDepartmentName: "Finance & Accounting",
    targetDepartmentId: DEPT_OPS_ID,
    targetDepartmentCode: "OPS",
    targetDepartmentName: "Operations",
    assigneeId: EMP_SPV002_ID,
    assigneeNik: "SPV002",
    assigneeName: "Budi Santoso",
    category: "Selisih Stok / Dokumen ERP",
    priority: "medium",
    status: "resolved",
    title: "Konfirmasi jam kerja mesin produksi batch Desember",
    description:
      "Diperlukan rekap jam operasi mesin line 2 untuk alokasi overhead bulanan.",
    attachmentFileName: null,
    attachmentSizeBytes: null,
    erpRefNumber: "MO/OPS/2026/1208",
    slaDueAt: "2026-12-25T09:00:00.000Z",
    resolvedAt: "2026-12-24T14:00:00.000Z",
    closedAt: "2026-12-24T16:00:00.000Z",
    comments: [],
    createdAt: "2026-12-23T09:00:00.000Z",
    updatedAt: "2026-12-24T16:00:00.000Z",
  },
];

// ============================================================================
// 6. NOTIFIKASI & PENGUMUMAN DASHBOARD
// ============================================================================

export const DEMO_NOTIFICATIONS: readonly NotificationRecord[] = [
  // Employee (KRY001)
  {
    id: "60000000-0000-4000-8000-000000000001",
    employeeId: EMP_KRY001_ID,
    type: "loan_overdue",
    title: "Pinjaman Aset Terlambat: PINJ/2026/0003",
    message:
      "Barcode Scanner Zebra DS2278 (AST-IT-001) telah melewati tanggal jatuh tempo. Segera kembalikan ke GA.",
    targetUrl: "/assets",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-29T05:00:00.000Z",
  },
  {
    id: "60000000-0000-4000-8000-000000000002",
    employeeId: EMP_KRY001_ID,
    type: "ticket_reply",
    title: "Balasan Baru pada Tiket TKT/2026/0001",
    message:
      "Dimas Pratama (IT) memperbarui progres pengecekan Wi-Fi Gudang B.",
    targetUrl: "/tickets",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-29T04:20:00.000Z",
  },
  {
    id: "60000000-0000-4000-8000-000000000003",
    employeeId: EMP_KRY001_ID,
    type: "request_approved",
    title: "Cuti Tahunan CUTI/2026/0001 Disetujui",
    message:
      "Pengajuan cuti tahunan Anda telah disetujui penuh oleh Atasan dan HR.",
    targetUrl: "/requests",
    isRead: true,
    readAt: "2026-12-21T04:00:00.000Z",
    createdAt: "2026-12-21T02:15:00.000Z",
  },
  // Lead (SPV001)
  {
    id: "60000000-0000-4000-8000-000000000004",
    employeeId: EMP_SPV001_ID,
    type: "lead_warning",
    title: "Peringatan Batas Respon: IZIN/2026/0001",
    message:
      "Pengajuan izin Operator Gudang mendekati batas eskalasi otomatis ke HR.",
    targetUrl: "/approvals",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-29T03:30:00.000Z",
  },
  {
    id: "60000000-0000-4000-8000-000000000005",
    employeeId: EMP_SPV001_ID,
    type: "approval_waiting",
    title: "Pengajuan Baru: CUTI/2026/0002",
    message: "Fajar Ramadhan mengajukan cuti tahunan 2 hari menunggu persetujuan tahap 1.",
    targetUrl: "/approvals",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-28T04:05:00.000Z",
  },
  {
    id: "60000000-0000-4000-8000-000000000006",
    employeeId: EMP_SPV001_ID,
    type: "ticket_assigned",
    title: "Tiket Masuk ke Gudang: TKT/2026/0006",
    message: "Divisi Operations meminta konfirmasi jadwal pengiriman urgent cabang Bekasi.",
    targetUrl: "/tickets",
    isRead: true,
    readAt: "2026-12-28T14:00:00.000Z",
    createdAt: "2026-12-28T13:00:00.000Z",
  },
  // HR/GA (HRG001)
  {
    id: "60000000-0000-4000-8000-000000000007",
    employeeId: EMP_HRG001_ID,
    type: "escalated_to_hr",
    title: "Eskalasi Otomatis ke HR: ABS/2026/0001",
    message:
      "Koreksi absen Agus Setiawan (OPS) melewati batas respon Lead dan masuk ke antrean HR.",
    targetUrl: "/approvals",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-27T06:05:00.000Z",
  },
  {
    id: "60000000-0000-4000-8000-000000000008",
    employeeId: EMP_HRG001_ID,
    type: "approval_waiting",
    title: "Menunggu Persetujuan Final: SPL/2026/0001",
    message:
      "Lembur rencana Operator Gudang telah disetujui Lead dan menunggu persetujuan tahap 2 HR.",
    targetUrl: "/approvals",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-27T05:35:00.000Z",
  },
  // Admin (ADM001)
  {
    id: "60000000-0000-4000-8000-000000000009",
    employeeId: EMP_ADM001_ID,
    type: "ticket_assigned",
    title: "Tiket Urgent Divisi IT: TKT/2026/0001",
    message:
      "Gangguan Access Point Wi-Fi Gudang B sedang ditangani tim IT Support.",
    targetUrl: "/tickets",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-29T06:46:00.000Z",
  },
  {
    id: "60000000-0000-4000-8000-000000000010",
    employeeId: EMP_ADM001_ID,
    type: "escalated_to_hr",
    title: "Pantauan Sistem: 1 Approval Eskalasi Aktif",
    message:
      "Pengajuan ABS/2026/0001 tereskalasi otomatis sesuai aturan SLA persetujuan.",
    targetUrl: "/approvals",
    isRead: true,
    readAt: "2026-12-28T01:00:00.000Z",
    createdAt: "2026-12-27T06:10:00.000Z",
  },
];

export interface DemoAnnouncementRecord {
  id: string;
  category: AnnouncementCategory;
  title: string;
  content: string;
  documentUrl: string | null;
  targetDepartmentId: string | null;
  isPinned: boolean;
  requiresAcknowledgment: boolean;
  isActive: boolean;
  publishedAt: string;
  expiresAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  startDate: string;
  endDate: string;
}

export const DEMO_ANNOUNCEMENTS: readonly DemoAnnouncementRecord[] = [
  {
    id: "70000000-0000-4000-8000-000000000001",
    category: "pengumuman",
    title: "Jadwal Cutoff Payroll & Tutup Buku Bulanan",
    content:
      "Seluruh pengajuan cuti, izin, koreksi absen, dan SPL lembur wajib sudah disetujui atasan dan HR sebelum tanggal 25 setiap bulan pukul 17:00 WIB. Pengajuan yang melewati batas cutoff akan otomatis diproses pada periode penggajian bulan berikutnya.",
    documentUrl: null,
    targetDepartmentId: null,
    isPinned: true,
    requiresAcknowledgment: true,
    isActive: true,
    publishedAt: "2027-01-02T01:00:00.000Z",
    expiresAt: null,
    createdBy: EMP_HRG001_ID,
    createdAt: "2027-01-02T01:00:00.000Z",
    updatedAt: "2027-01-02T01:00:00.000Z",
    startDate: "2026-01-01",
    endDate: "2027-12-31",
  },
  {
    id: "70000000-0000-4000-8000-000000000002",
    category: "memo",
    title: "Memo Kebijakan Lembur & Pengajuan SPL 2027",
    content:
      "Efektif 1 Januari 2027, seluruh lembur operasional wajib didahului pengajuan SPL Rencana di portal SERAK minimal 2 jam sebelum jam kerja berakhir. Tarif lembur mengikuti kategori kontrak (Harian Lepas, PKWT, PKWTT) dan persetujuan 2 lapis (Atasan Langsung → HR/GA).",
    documentUrl: "https://docs.serak.internal/memo/kebijakan-lembur-spl-2027.pdf",
    targetDepartmentId: null,
    isPinned: true,
    requiresAcknowledgment: true,
    isActive: true,
    publishedAt: "2027-01-01T02:00:00.000Z",
    expiresAt: null,
    createdBy: EMP_HRG001_ID,
    createdAt: "2027-01-01T02:00:00.000Z",
    updatedAt: "2027-01-01T02:00:00.000Z",
    startDate: "2026-01-01",
    endDate: "2027-12-31",
  },
  {
    id: "70000000-0000-4000-8000-000000000003",
    category: "sop",
    title: "SOP Peminjaman Aset, Pengembalian & Pelaporan Rusak",
    content:
      "1. Cek ketersediaan unit di menu Aset & Pinjaman sebelum mengambil perangkat.\n2. Pengembalian melewati jatuh tempo dikenakan denda harian sesuai kebijakan kategori.\n3. Jika perangkat rusak saat digunakan, wajib pilih status rusak saat pengembalian agar tiket maintenance otomatis dikirim ke divisi IT/GA.",
    documentUrl:
      "https://docs.serak.internal/sop/peminjaman-aset-dan-pelaporan-rusak.pdf",
    targetDepartmentId: null,
    isPinned: false,
    requiresAcknowledgment: true,
    isActive: true,
    publishedAt: "2026-12-28T03:00:00.000Z",
    expiresAt: null,
    createdBy: EMP_ADM001_ID,
    createdAt: "2026-12-28T03:00:00.000Z",
    updatedAt: "2026-12-28T03:00:00.000Z",
    startDate: "2026-01-01",
    endDate: "2027-12-31",
  },
  {
    id: "70000000-0000-4000-8000-000000000004",
    category: "sop",
    title: "SOP Resign Clearance & Serah Terima Inventaris",
    content:
      "Karyawan yang mengajukan pengunduran diri wajib menyelesaikan seluruh checklist clearance minimal H-3 sebelum hari kerja terakhir: pengembalian aset pinjaman, serah terima aset inventaris tetap, pencabutan lisensi SaaS aktif oleh IT, serta penyelesaian approval HR yang masih menggantung.",
    documentUrl:
      "https://docs.serak.internal/sop/resign-clearance-offboarding.pdf",
    targetDepartmentId: null,
    isPinned: false,
    requiresAcknowledgment: false,
    isActive: true,
    publishedAt: "2026-12-20T04:00:00.000Z",
    expiresAt: null,
    createdBy: EMP_HRG001_ID,
    createdAt: "2026-12-20T04:00:00.000Z",
    updatedAt: "2026-12-20T04:00:00.000Z",
    startDate: "2026-01-01",
    endDate: "2027-12-31",
  },
  {
    id: "70000000-0000-4000-8000-000000000005",
    category: "pengumuman",
    title: "Briefing K3 Area Dermaga & Jalur Forklift Gudang",
    content:
      "Khusus tim Warehouse & Logistics: wajib mengenakan rompi reflektif, sepatu safety, dan mengecek fungsi rem hand-pallet sebelum memulai shift pagi di Gudang A & B.",
    documentUrl: null,
    targetDepartmentId: DEPT_WH_ID,
    isPinned: false,
    requiresAcknowledgment: false,
    isActive: true,
    publishedAt: "2026-12-26T01:30:00.000Z",
    expiresAt: null,
    createdBy: EMP_HRG001_ID,
    createdAt: "2026-12-26T01:30:00.000Z",
    updatedAt: "2026-12-26T01:30:00.000Z",
    startDate: "2026-01-01",
    endDate: "2027-12-31",
  },
];

// Initial read receipts untuk demo (key = `${announcementId}::${employeeId}`)
const INITIAL_DEMO_ANNOUNCEMENT_READS: ReadonlyArray<{
  announcementId: string;
  employeeId: string;
  readAt: string;
}> = [
  {
    announcementId: "70000000-0000-4000-8000-000000000001",
    employeeId: EMP_HRG001_ID,
    readAt: "2027-01-02T01:05:00.000Z",
  },
  {
    announcementId: "70000000-0000-4000-8000-000000000001",
    employeeId: EMP_ADM001_ID,
    readAt: "2027-01-02T01:20:00.000Z",
  },
  {
    announcementId: "70000000-0000-4000-8000-000000000001",
    employeeId: EMP_SPV002_ID,
    readAt: "2027-01-02T02:10:00.000Z",
  },
  {
    announcementId: "70000000-0000-4000-8000-000000000002",
    employeeId: EMP_HRG001_ID,
    readAt: "2027-01-01T02:15:00.000Z",
  },
  {
    announcementId: "70000000-0000-4000-8000-000000000002",
    employeeId: EMP_KRY002_ID,
    readAt: "2027-01-01T05:00:00.000Z",
  },
  {
    announcementId: "70000000-0000-4000-8000-000000000003",
    employeeId: EMP_KRY001_ID,
    readAt: "2026-12-29T02:00:00.000Z",
  },
  {
    announcementId: "70000000-0000-4000-8000-000000000003",
    employeeId: EMP_SPV001_ID,
    readAt: "2026-12-29T03:00:00.000Z",
  },
  {
    announcementId: "70000000-0000-4000-8000-000000000003",
    employeeId: EMP_ADM001_ID,
    readAt: "2026-12-28T03:10:00.000Z",
  },
];

// State simulasi in-memory khusus DEMO_MODE (0 DB calls)
const demoAnnouncementReadsMap = new Map<string, string>(
  INITIAL_DEMO_ANNOUNCEMENT_READS.map((r) => [
    `${r.announcementId}::${r.employeeId}`,
    r.readAt,
  ]),
);
let demoExtraAnnouncements: DemoAnnouncementRecord[] = [];
const demoAnnouncementOverrides = new Map<
  string,
  Partial<DemoAnnouncementRecord>
>();
const demoEscalatedRequestsMap = new Map<string, string>();
let demoAnnouncementSeq = 100;

const demoGlobalStore = globalThis as typeof globalThis & {
  __serakDemoEnabledModules?: EnabledModulesMap;
};

export function getDemoEnabledModules(): EnabledModulesMap {
  if (!demoGlobalStore.__serakDemoEnabledModules) {
    demoGlobalStore.__serakDemoEnabledModules = { ...DEFAULT_ENABLED_MODULES };
  }
  return { ...demoGlobalStore.__serakDemoEnabledModules };
}

export function setDemoEnabledModules(input: unknown): EnabledModulesMap {
  const next = normalizeEnabledModules(input);
  demoGlobalStore.__serakDemoEnabledModules = { ...next };
  return { ...next };
}

export function resetDemoEnabledModules(): void {
  demoGlobalStore.__serakDemoEnabledModules = { ...DEFAULT_ENABLED_MODULES };
}

export function resetDemoGovernanceState(): void {
  resetDemoEnabledModules();
  demoAnnouncementReadsMap.clear();
  for (const r of INITIAL_DEMO_ANNOUNCEMENT_READS) {
    demoAnnouncementReadsMap.set(
      `${r.announcementId}::${r.employeeId}`,
      r.readAt,
    );
  }
  demoExtraAnnouncements = [];
  demoAnnouncementOverrides.clear();
  demoEscalatedRequestsMap.clear();
  demoAnnouncementSeq = 100;
}

function getAllDemoAnnouncementsRaw(): DemoAnnouncementRecord[] {
  const combined = [...demoExtraAnnouncements, ...DEMO_ANNOUNCEMENTS];
  return combined.map((item) => {
    const override = demoAnnouncementOverrides.get(item.id);
    return override ? { ...item, ...override } : { ...item };
  });
}

export function getDemoAnnouncementsForActor(actor: {
  id: string;
  role: UserRole;
  departmentId: string;
}): AnnouncementItem[] {
  const isManager = canManageAnnouncements(actor.role);
  const now = new Date();
  const activeEmployees = DEMO_EMPLOYEES.filter((e) => e.status === "active");

  const visible = getAllDemoAnnouncementsRaw().filter((item) =>
    canEmployeeViewAnnouncement(
      {
        isActive: item.isActive,
        targetDepartmentId: item.targetDepartmentId,
        expiresAt: item.expiresAt,
      },
      actor,
      now,
    ),
  );

  const mapped: AnnouncementItem[] = visible.map((item) => {
    const dept = item.targetDepartmentId
      ? (DEPARTMENT_BY_ID.get(item.targetDepartmentId) ?? null)
      : null;
    const author = EMPLOYEE_BY_ID.get(item.createdBy);
    const ackAt =
      demoAnnouncementReadsMap.get(`${item.id}::${actor.id}`) ?? null;

    let readCount: number | undefined;
    let targetAudienceCount: number | undefined;
    if (isManager) {
      const audience = item.targetDepartmentId
        ? activeEmployees.filter(
            (e) => e.departmentId === item.targetDepartmentId,
          )
        : activeEmployees;
      targetAudienceCount = audience.length;
      readCount = audience.filter((e) =>
        demoAnnouncementReadsMap.has(`${item.id}::${e.id}`),
      ).length;
    }

    return {
      id: item.id,
      category: item.category,
      title: item.title,
      content: item.content,
      documentUrl: item.documentUrl,
      targetDepartmentId: item.targetDepartmentId,
      targetDepartmentCode: dept?.code ?? null,
      targetDepartmentName: dept?.name ?? null,
      isPinned: item.isPinned,
      requiresAcknowledgment: item.requiresAcknowledgment,
      isActive: item.isActive,
      publishedAt: item.publishedAt,
      expiresAt: item.expiresAt,
      createdBy: item.createdBy,
      createdByName: author?.fullName ?? "HR & GA",
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      hasAcknowledged: ackAt !== null,
      acknowledgedAt: ackAt,
      ...(isManager ? { readCount, targetAudienceCount } : {}),
    };
  });

  return sortAnnouncementsPinnedFirst(mapped);
}

export function getDemoUnreadRequiredAnnouncementCount(actor: {
  id: string;
  role: UserRole;
  departmentId: string;
}): number {
  const now = new Date();
  return getAllDemoAnnouncementsRaw().filter((item) => {
    if (!item.isActive || !item.requiresAcknowledgment) return false;
    if (isAnnouncementExpired(item.expiresAt, now)) return false;
    if (
      item.targetDepartmentId !== null &&
      item.targetDepartmentId !== actor.departmentId
    ) {
      return false;
    }
    return !demoAnnouncementReadsMap.has(`${item.id}::${actor.id}`);
  }).length;
}

export function getDemoDashboardAnnouncementHighlights(
  actor: { id: string; role: UserRole; departmentId: string },
  limit = 2,
): { items: AnnouncementItem[]; unreadRequiredCount: number } {
  const now = new Date();
  const visible = getDemoAnnouncementsForActor(actor).filter(
    (item) =>
      item.isActive &&
      !isAnnouncementExpired(item.expiresAt, now) &&
      (item.targetDepartmentId === null ||
        item.targetDepartmentId === actor.departmentId),
  );

  const unreadRequiredCount = visible.filter(
    (item) => item.requiresAcknowledgment && !item.hasAcknowledged,
  ).length;

  const prioritized = [...visible].sort((a, b) => {
    const aUnreadReq = a.requiresAcknowledgment && !a.hasAcknowledged ? 1 : 0;
    const bUnreadReq = b.requiresAcknowledgment && !b.hasAcknowledged ? 1 : 0;
    if (aUnreadReq !== bUnreadReq) return bUnreadReq - aUnreadReq;
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  return {
    items: prioritized.slice(0, limit),
    unreadRequiredCount,
  };
}

export function getDemoAnnouncementReadReceipts(
  announcementId: string,
): AnnouncementReadStats | null {
  const item = getAllDemoAnnouncementsRaw().find((a) => a.id === announcementId);
  if (!item) return null;

  const targetDept = item.targetDepartmentId
    ? (DEPARTMENT_BY_ID.get(item.targetDepartmentId) ?? null)
    : null;
  const audience = DEMO_EMPLOYEES.filter(
    (e) =>
      e.status === "active" &&
      (item.targetDepartmentId === null ||
        e.departmentId === item.targetDepartmentId),
  );

  const entries: AnnouncementReadReceiptEntry[] = audience.map((emp) => {
    const dept = DEPARTMENT_BY_ID.get(emp.departmentId);
    const readAt =
      demoAnnouncementReadsMap.get(`${item.id}::${emp.id}`) ?? null;
    return {
      employeeId: emp.id,
      nik: emp.nik,
      fullName: emp.fullName,
      departmentCode: dept?.code ?? "-",
      departmentName: dept?.name ?? "-",
      hasRead: readAt !== null,
      readAt,
    };
  });

  entries.sort((a, b) => {
    if (a.hasRead !== b.hasRead) return a.hasRead ? 1 : -1;
    return a.fullName.localeCompare(b.fullName);
  });

  const readCount = entries.filter((e) => e.hasRead).length;
  return {
    announcementId: item.id,
    title: item.title,
    category: item.category,
    targetLabel: targetDept
      ? `${targetDept.name} (${targetDept.code})`
      : "Seluruh Perusahaan",
    readCount,
    totalAudience: entries.length,
    percentage: computeReadReceiptPercentage(readCount, entries.length),
    entries,
  };
}

export function simulateDemoAcknowledgeAnnouncement(
  actor: { id: string; role: UserRole; departmentId: string },
  announcementId: string,
): { announcementId: string; readAt: string; alreadyAcknowledged: boolean } {
  const item = getAllDemoAnnouncementsRaw().find((a) => a.id === announcementId);
  if (!item) {
    throw new Error("Pengumuman tidak ditemukan.");
  }
  if (
    !canEmployeeAcknowledgeAnnouncement(
      {
        isActive: item.isActive,
        targetDepartmentId: item.targetDepartmentId,
        expiresAt: item.expiresAt,
      },
      actor,
    )
  ) {
    throw new Error(
      "Anda tidak memiliki akses untuk mengonfirmasi pengumuman ini.",
    );
  }

  const key = `${announcementId}::${actor.id}`;
  const existing = demoAnnouncementReadsMap.get(key);
  if (existing) {
    return {
      announcementId,
      readAt: existing,
      alreadyAcknowledged: true,
    };
  }
  const nowIso = new Date().toISOString();
  demoAnnouncementReadsMap.set(key, nowIso);
  return {
    announcementId,
    readAt: nowIso,
    alreadyAcknowledged: false,
  };
}

export function simulateDemoCreateAnnouncement(
  actor: { id: string },
  input: {
    category: AnnouncementCategory;
    title: string;
    content: string;
    documentUrl: string | null;
    targetDepartmentId: string | null;
    isPinned: boolean;
    requiresAcknowledgment: boolean;
    expiresAt: string | null;
  },
): DemoAnnouncementRecord {
  demoAnnouncementSeq += 1;
  const nowIso = new Date().toISOString();
  const id = `70000000-0000-4000-8000-000000000${String(demoAnnouncementSeq).padStart(3, "0")}`;
  const record: DemoAnnouncementRecord = {
    id,
    category: input.category,
    title: input.title,
    content: input.content,
    documentUrl: input.documentUrl,
    targetDepartmentId: input.targetDepartmentId,
    isPinned: input.isPinned,
    requiresAcknowledgment: input.requiresAcknowledgment,
    isActive: true,
    publishedAt: nowIso,
    expiresAt: input.expiresAt,
    createdBy: actor.id,
    createdAt: nowIso,
    updatedAt: nowIso,
    startDate: nowIso.slice(0, 10),
    endDate: input.expiresAt ? input.expiresAt.slice(0, 10) : "2027-12-31",
  };
  demoExtraAnnouncements = [record, ...demoExtraAnnouncements];
  return record;
}

export function simulateDemoUpdateAnnouncement(input: {
  id: string;
  category: AnnouncementCategory;
  title: string;
  content: string;
  documentUrl: string | null;
  targetDepartmentId: string | null;
  isPinned: boolean;
  requiresAcknowledgment: boolean;
  expiresAt: string | null;
}): { id: string; title: string } {
  const existing = getAllDemoAnnouncementsRaw().find((a) => a.id === input.id);
  if (!existing) {
    throw new Error("Pengumuman tidak ditemukan.");
  }
  const nowIso = new Date().toISOString();
  demoAnnouncementOverrides.set(input.id, {
    category: input.category,
    title: input.title,
    content: input.content,
    documentUrl: input.documentUrl,
    targetDepartmentId: input.targetDepartmentId,
    isPinned: input.isPinned,
    requiresAcknowledgment: input.requiresAcknowledgment,
    expiresAt: input.expiresAt,
    updatedAt: nowIso,
  });
  return { id: input.id, title: input.title };
}

export function simulateDemoTogglePinAnnouncement(
  id: string,
  isPinned: boolean,
): { id: string; isPinned: boolean } {
  const existing = getAllDemoAnnouncementsRaw().find((a) => a.id === id);
  if (!existing) {
    throw new Error("Pengumuman tidak ditemukan.");
  }
  const prev = demoAnnouncementOverrides.get(id) ?? {};
  demoAnnouncementOverrides.set(id, {
    ...prev,
    isPinned,
    updatedAt: new Date().toISOString(),
  });
  return { id, isPinned };
}

export function simulateDemoArchiveAnnouncement(
  id: string,
  isActive: boolean,
): { id: string; isActive: boolean } {
  const existing = getAllDemoAnnouncementsRaw().find((a) => a.id === id);
  if (!existing) {
    throw new Error("Pengumuman tidak ditemukan.");
  }
  const prev = demoAnnouncementOverrides.get(id) ?? {};
  demoAnnouncementOverrides.set(id, {
    ...prev,
    isActive,
    updatedAt: new Date().toISOString(),
  });
  return { id, isActive };
}

export function simulateDemoEscalationSweep(
  now: Date = new Date(),
  options?: { dryRun?: boolean },
): ApprovalEscalationSweepResult {
  const dryRun = options?.dryRun ?? false;
  const activeDelegations = DEMO_APPROVER_DELEGATIONS.filter((d) =>
    isDelegationActiveOnDate(d, now),
  );
  const candidates = DEMO_HR_REQUESTS.filter(
    (req) =>
      req.status === "waiting_lead" &&
      req.escalatedAt === null &&
      !demoEscalatedRequestsMap.has(req.id),
  );

  const escalatedItems: EscalatedRequestSummary[] = [];

  for (const req of candidates) {
    const deadlineIso = req.leadDeadlineAt ?? req.createdAt;
    const deadline = new Date(deadlineIso);
    if (Number.isNaN(deadline.getTime()) || now.getTime() < deadline.getTime()) {
      continue;
    }

    const resolved = req.currentLeadId
      ? resolveEffectiveApprover(req.currentLeadId, activeDelegations, now)
      : null;

    if (!dryRun) {
      demoEscalatedRequestsMap.set(req.id, now.toISOString());
    }

    escalatedItems.push({
      requestId: req.id,
      requestNo: req.requestNo,
      type: req.type,
      requesterId: req.requesterId,
      requesterName: req.requesterName,
      previousLeadId: req.currentLeadId,
      effectiveApproverId: resolved?.effectiveApproverId ?? null,
      deadlineAt: deadline.toISOString(),
      escalatedAt: now.toISOString(),
    });
  }

  return {
    sweptAt: now.toISOString(),
    scannedCount: candidates.length,
    escalatedCount: escalatedItems.length,
    dryRun,
    escalatedItems,
  };
}

// ============================================================================
// 7. QUERY SELECTORS IN-MEMORY (DENGAN FILTER RBAC / ANTI-IDOR)
// ============================================================================

export function getDemoDashboardData(actor: ActiveEmployeeSession) {
  const dept = DEPARTMENT_BY_ID.get(actor.departmentId) ?? null;
  const manager = actor.managerId
    ? (EMPLOYEE_BY_ID.get(actor.managerId) ?? null)
    : null;
  const emp = EMPLOYEE_BY_ID.get(actor.id);

  const announcements = DEMO_ANNOUNCEMENTS.filter(
    (item) =>
      item.targetDepartmentId === null ||
      item.targetDepartmentId === actor.departmentId,
  ).map((item) => ({
    id: item.id,
    title: item.title,
    content: item.content,
    startDate: item.startDate,
    endDate: item.endDate,
  }));

  return {
    departmentRow: dept ? { name: dept.name, code: dept.code } : null,
    managerRow: manager
      ? { fullName: manager.fullName, nik: manager.nik }
      : null,
    leaveBalanceRow: emp
      ? {
          quotaDays: emp.leaveQuotaDays.toFixed(2),
          usedDays: emp.leaveUsedDays.toFixed(2),
        }
      : null,
    activeAnnouncements: announcements,
  };
}

export function getDemoNotifications(
  employeeId: string,
  limit = 20,
): NotificationFeedItem[] {
  return DEMO_NOTIFICATIONS.filter((item) => item.employeeId === employeeId)
    .slice(0, limit)
    .map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      message: row.message,
      targetUrl: row.targetUrl,
      isRead: row.isRead,
      createdAt: row.createdAt,
    }));
}

export function getDemoUnreadNotificationCount(employeeId: string): number {
  return DEMO_NOTIFICATIONS.filter(
    (item) => item.employeeId === employeeId && !item.isRead,
  ).length;
}

export function getDemoAssetCategories(): AssetCategoryRecord[] {
  return [...DEMO_ASSET_CATEGORIES]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((cat) => ({ ...cat }));
}

export function getDemoSettingsAssetCategories(): SettingsAssetCategoryRecord[] {
  return [...DEMO_ASSET_CATEGORIES]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((cat) => ({
      id: cat.id,
      name: cat.name,
      dailyFineOverride:
        cat.dailyFineOverride !== null
          ? cat.dailyFineOverride.toFixed(2)
          : null,
      maxLoanDaysOverride: cat.maxLoanDaysOverride,
      gracePeriodDaysOverride: cat.gracePeriodDaysOverride,
      maintenanceDepartmentId: cat.maintenanceDepartmentId ?? null,
      maintenanceDepartmentCode: cat.maintenanceDepartmentCode ?? null,
      maintenanceDepartmentName: cat.maintenanceDepartmentName ?? null,
      updatedAt: "2026-12-20T08:00:00.000Z",
    }));
}

export function getDemoAssetCatalog(): AssetCatalogItem[] {
  return [...DEMO_ASSETS]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((asset) => ({ ...asset }));
}

export function getDemoAssetLoans(options?: {
  employeeId?: string;
}): AssetLoanRecord[] {
  const filtered = options?.employeeId
    ? DEMO_ASSET_LOANS.filter((loan) => loan.employeeId === options.employeeId)
    : DEMO_ASSET_LOANS;

  return [...filtered]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((loan) => ({ ...loan }));
}

function stripInternalRequestFields(
  fixture: DemoHrRequestFixture,
): HrRequestItem {
  const { currentLeadId: _currentLeadId, ...publicItem } = fixture;
  return {
    ...publicItem,
    payload: { ...publicItem.payload },
    approvalHistory: publicItem.approvalHistory.map((h) => ({ ...h })),
  };
}

export function getDemoRequestActorProfile(
  employeeId: string,
): RequestActorProfile {
  const emp = EMPLOYEE_BY_ID.get(employeeId);
  if (!emp) {
    return {
      id: employeeId,
      nik: "-",
      fullName: "-",
      departmentName: "-",
      contractType: "pkwt",
      currentJoinDate: new Date().toISOString().slice(0, 10),
    };
  }
  const dept = DEPARTMENT_BY_ID.get(emp.departmentId);
  return {
    id: emp.id,
    nik: emp.nik,
    fullName: emp.fullName,
    departmentName: dept?.name ?? "-",
    contractType: emp.contractType,
    currentJoinDate: emp.currentJoinDate,
  };
}

export function getDemoLeaveBalance(
  employeeId: string,
  year: number = new Date().getUTCFullYear(),
): LeaveBalanceSummary {
  const emp = EMPLOYEE_BY_ID.get(employeeId);
  let quotaDays = emp?.leaveQuotaDays ?? 0;
  const usedDays = emp?.leaveUsedDays ?? 0;

  if (!emp) {
    quotaDays = 0;
  } else if (quotaDays === 0) {
    const todayIso = new Date().toISOString().slice(0, 10);
    quotaDays = calculateAnnualLeaveEntitlement(
      emp.contractType,
      emp.currentJoinDate,
      todayIso,
      DEFAULT_HR_COMPENSATION_POLICY,
    ).quotaDays;
  }

  let pendingDays = 0;
  for (const req of DEMO_HR_REQUESTS) {
    if (
      req.requesterId === employeeId &&
      req.type === "leave" &&
      (req.status === "waiting_lead" || req.status === "pending_hr")
    ) {
      const payload = req.payload as LeavePayload;
      if (
        payload.leaveSubtype === "tahunan" &&
        payload.startDate.startsWith(String(year))
      ) {
        pendingDays += payload.durationDays;
      }
    }
  }

  return {
    year,
    leaveType: "tahunan",
    quotaDays,
    usedDays,
    pendingDays,
    remainingDays: Math.max(0, quotaDays - usedDays - pendingDays),
  };
}

export function getDemoHrRequests(actor: {
  id: string;
  role: UserRole;
  departmentId: string;
}): HrRequestItem[] {
  const visible = DEMO_HR_REQUESTS.filter((req) => {
    if (actor.role === "employee") {
      return req.requesterId === actor.id;
    }
    if (actor.role === "lead") {
      return req.requesterId === actor.id || req.currentLeadId === actor.id;
    }
    return true;
  });

  return [...visible]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(stripInternalRequestFields);
}

export function getDemoTeamLeaveCalendar(actor: {
  id: string;
  role: UserRole;
  departmentId: string;
}): TeamLeaveCalendarItem[] {
  const isElevated = actor.role === "admin" || actor.role === "hr_ga";
  return DEMO_HR_REQUESTS.filter(
    (req) =>
      req.type === "leave" &&
      (req.status === "approved" ||
        req.status === "pending_hr" ||
        req.status === "waiting_lead") &&
      (isElevated || req.departmentId === actor.departmentId),
  )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((req) => {
      const payload = req.payload as LeavePayload;
      const emp = EMPLOYEE_BY_ID.get(req.requesterId);
      return {
        id: req.id,
        employeeNik: req.requesterNik,
        employeeName: req.requesterName,
        jobTitle: emp?.jobTitle ?? req.departmentName,
        departmentName: req.departmentName,
        leaveSubtype: payload.leaveSubtype,
        startDate: payload.startDate,
        endDate: payload.endDate,
        durationDays: payload.durationDays,
        status: req.status as TeamLeaveCalendarItem["status"],
      };
    });
}

function summarizeDemoRequestPayload(payload: RequestPayload): {
  summaryTitle: string;
  scheduleMono: string;
  detailText: string;
} {
  switch (payload.kind) {
    case "leave":
      return {
        summaryTitle: LEAVE_SUBTYPE_LABELS[payload.leaveSubtype] ?? "Cuti",
        scheduleMono: `${formatDateWib(payload.startDate)} – ${formatDateWib(payload.endDate)} (${payload.durationDays}h)`,
        detailText: payload.reason,
      };
    case "permit":
      return {
        summaryTitle: PERMIT_CATEGORY_LABELS[payload.permitCategory] ?? "Izin",
        scheduleMono: `${formatDateWib(payload.date)} · ${payload.startTime}–${payload.endTime}`,
        detailText: payload.reason,
      };
    case "overtime":
      return {
        summaryTitle: `SPL ${payload.mode === "rencana" ? "Rencana" : "Aktual"}`,
        scheduleMono: `${formatDateWib(payload.date)} · ${payload.durationHours} jam`,
        detailText: payload.workDescription,
      };
    case "attendance_fix":
      return {
        summaryTitle:
          ATTENDANCE_ISSUE_LABELS[payload.issueCategory] ?? "Koreksi Absen",
        scheduleMono: `${formatDateWib(payload.date)} · ${payload.expectedClockIn}–${payload.expectedClockOut}`,
        detailText: payload.reason,
      };
  }
}

export function getDemoApprovalQueue(actor: {
  id: string;
  role: UserRole;
  departmentId: string;
}): ApprovalQueueItem[] {
  if (actor.role === "employee") {
    return [];
  }

  const visibleStatuses = new Set([
    "waiting_lead",
    "pending_hr",
    "approved",
    "rejected",
  ]);
  const now = new Date();
  const activeDelegations = DEMO_APPROVER_DELEGATIONS.filter((d) =>
    isDelegationActiveOnDate(d, now),
  );
  const activeDelegationByLeadId = new Map(
    activeDelegations.map((d) => [d.leadId, d]),
  );
  const delegatedLeadIdsForActor = new Set(
    activeDelegations
      .filter((d) => d.delegateId === actor.id && d.leadId !== actor.id)
      .map((d) => d.leadId),
  );

  const filtered = DEMO_HR_REQUESTS.filter((req) => {
    if (!visibleStatuses.has(req.status)) {
      return false;
    }
    if (actor.role === "lead") {
      return (
        req.currentLeadId === actor.id ||
        (req.currentLeadId !== null &&
          delegatedLeadIdsForActor.has(req.currentLeadId))
      );
    }
    return true;
  });

  return [...filtered]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((req) => {
      const dept = DEPARTMENT_BY_ID.get(req.departmentId);
      const summary = summarizeDemoRequestPayload(req.payload);
      const lastDec = [...req.approvalHistory]
        .reverse()
        .find(
          (h) =>
            h.action === "approve" ||
            h.action === "reject" ||
            h.action === "escalate",
        );

      const demoEscalatedAt = demoEscalatedRequestsMap.get(req.id) ?? null;
      const effectiveStatus = demoEscalatedAt ? "pending_hr" : req.status;
      const effectiveEscalatedFromLead =
        req.escalatedFromLead || demoEscalatedAt !== null;
      const effectiveEscalatedAt = demoEscalatedAt ?? req.escalatedAt;

      const activeDel = req.currentLeadId
        ? activeDelegationByLeadId.get(req.currentLeadId)
        : undefined;
      const isDelegated = Boolean(
        activeDel && effectiveStatus === "waiting_lead",
      );

      const isOverdueSla = isApprovalSlaOverdue(
        {
          status: effectiveStatus,
          leadDeadlineAt: req.leadDeadlineAt,
          escalatedAt: effectiveEscalatedAt,
          escalatedFromLead: effectiveEscalatedFromLead,
        },
        now,
      );

      return {
        id: req.id,
        requestNo: req.requestNo,
        type: req.type,
        requesterId: req.requesterId,
        requesterNik: req.requesterNik,
        requesterName: req.requesterName,
        departmentCode: dept?.code ?? "WH",
        departmentName: req.departmentName,
        currentLeadId: req.currentLeadId,
        currentLeadName: req.currentLeadName,
        isDelegated,
        delegatedFromName: isDelegated ? (activeDel?.leadName ?? null) : null,
        delegatedFromNik: isDelegated ? (activeDel?.leadNik ?? null) : null,
        isOverdueSla,
        status: effectiveStatus,
        stepLevel: effectiveStatus === "waiting_lead" ? 1 : 2,
        submittedAt: req.submittedAt ?? req.createdAt,
        leadWarningAt: req.leadWarningAt ?? req.createdAt,
        leadDeadlineAt: req.leadDeadlineAt ?? req.createdAt,
        isNearDeadline: req.isNearDeadline,
        escalatedFromLead: effectiveEscalatedFromLead,
        escalatedAt: effectiveEscalatedAt,
        summaryTitle: summary.summaryTitle,
        scheduleMono: summary.scheduleMono,
        detailText: summary.detailText,
        attachmentFileName: req.attachmentFileName,
        rejectReason: req.rejectReason,
        lastDecisionBy: demoEscalatedAt
          ? "Sistem Eskalasi Otomatis"
          : (lastDec?.actorName ?? null),
        lastDecisionAt: demoEscalatedAt ?? lastDec?.createdAt ?? null,
        lastDecisionNote: demoEscalatedAt
          ? "Eskalasi otomatis ke HR karena melewati SLA persetujuan atasan."
          : (lastDec?.note ?? null),
      };
    });
}

export function getDemoApproverDelegations(actor: {
  id: string;
  role: UserRole;
  departmentId: string;
}): ApproverDelegationRecord[] {
  if (actor.role === "employee") {
    return [];
  }
  const filtered =
    actor.role === "lead"
      ? DEMO_APPROVER_DELEGATIONS.filter(
          (d) => d.leadId === actor.id || d.delegateId === actor.id,
        )
      : DEMO_APPROVER_DELEGATIONS;

  return filtered.map((d) => ({ ...d }));
}

export function getDemoDelegateCandidates(
  actorId: string,
): DelegateCandidate[] {
  return DEMO_EMPLOYEES.filter(
    (emp) =>
      emp.status === "active" &&
      emp.id !== actorId &&
      (emp.role === "lead" || emp.role === "hr_ga" || emp.role === "admin"),
  )
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .map((emp) => {
      const dept = DEPARTMENT_BY_ID.get(emp.departmentId)!;
      return {
        id: emp.id,
        nik: emp.nik,
        fullName: emp.fullName,
        departmentCode: dept.code,
        departmentName: dept.name,
        roleLabel: ROLE_LABELS[emp.role],
      };
    });
}

export function getDemoApprovalDepartments(): Array<{
  code: string;
  name: string;
}> {
  return [...DEMO_DEPARTMENTS]
    .filter((d) => d.isActive)
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((d) => ({ code: d.code, name: d.name }));
}

export function getDemoTickets(actor: {
  id: string;
  role: UserRole;
  departmentId: string;
}): TicketItem[] {
  const filtered = DEMO_TICKETS.filter((ticket) => {
    if (actor.role === "admin" || actor.role === "hr_ga") {
      return true;
    }
    if (actor.role === "lead") {
      return (
        ticket.reporterId === actor.id ||
        ticket.assigneeId === actor.id ||
        ticket.sourceDepartmentId === actor.departmentId ||
        ticket.targetDepartmentId === actor.departmentId
      );
    }
    return (
      ticket.reporterId === actor.id ||
      ticket.assigneeId === actor.id ||
      ticket.targetDepartmentId === actor.departmentId
    );
  });

  return [...filtered]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ sourceDepartmentId: _sourceDeptId, ...publicTicket }) => ({
      ...publicTicket,
      comments: publicTicket.comments.map((c) => ({ ...c })),
    }));
}

export function getDemoTicketDepartmentOptions(): TicketDepartmentOption[] {
  return [...DEMO_DEPARTMENTS]
    .filter((d) => d.isActive)
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((d) => ({ id: d.id, code: d.code, name: d.name }));
}

export function getDemoTicketAssigneeOptions(): TicketAssigneeOption[] {
  return DEMO_EMPLOYEES.filter((emp) => emp.status === "active")
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .map((emp) => ({
      id: emp.id,
      nik: emp.nik,
      fullName: emp.fullName,
      departmentCode: DEPARTMENT_BY_ID.get(emp.departmentId)?.code ?? "WH",
    }));
}

export function getDemoActiveDepartments(): DepartmentOption[] {
  return [...DEMO_DEPARTMENTS]
    .filter((d) => d.isActive)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((d) => ({ id: d.id, code: d.code, name: d.name }));
}

export function getDemoActiveApproverCandidates(
  excludeEmployeeId?: string,
): ApproverOption[] {
  return DEMO_EMPLOYEES.filter(
    (emp) => emp.status === "active" && emp.id !== excludeEmployeeId,
  )
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .map((emp) => ({
      id: emp.id,
      nik: emp.nik,
      fullName: emp.fullName,
      role: emp.role,
      departmentName: DEPARTMENT_BY_ID.get(emp.departmentId)?.name ?? "-",
    }));
}

function toEmployeeListItem(emp: DemoEmployeeFixture): EmployeeListItem {
  const dept = DEPARTMENT_BY_ID.get(emp.departmentId);
  const mgr = emp.managerId ? EMPLOYEE_BY_ID.get(emp.managerId) : null;
  return {
    id: emp.id,
    nik: emp.nik,
    fullName: emp.fullName,
    email: emp.email,
    phone: emp.phone,
    departmentId: emp.departmentId,
    departmentCode: dept?.code ?? "WH",
    departmentName: dept?.name ?? "-",
    managerId: emp.managerId,
    managerName: mgr?.fullName ?? null,
    role: emp.role,
    status: emp.status,
    contractType: emp.contractType,
    mustChangePassword: emp.mustChangePassword,
    rehireEligible: emp.rehireEligible,
    currentJoinDate: emp.currentJoinDate,
    exitDate: emp.exitDate,
  };
}

export function getDemoEmployees(
  filters: EmployeeFilterInput = {},
): EmployeeListItem[] {
  const q = filters.search?.trim().toLowerCase() ?? "";
  return DEMO_EMPLOYEES.filter((emp) => {
    if (filters.status && filters.status !== "all" && emp.status !== filters.status) {
      return false;
    }
    if (
      filters.departmentId &&
      filters.departmentId !== "all" &&
      emp.departmentId !== filters.departmentId
    ) {
      return false;
    }
    if (q) {
      const hay =
        `${emp.nik} ${emp.fullName} ${emp.email ?? ""}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  })
    .sort(
      (a, b) =>
        a.status.localeCompare(b.status) ||
        a.fullName.localeCompare(b.fullName),
    )
    .map(toEmployeeListItem);
}

export function getDemoEmployeeOffboardingClearance(
  employeeId: string,
): EmployeeOffboardingClearance {
  const permanentAssets = DEMO_ASSETS.filter(
    (asset) =>
      asset.allocationMode === "inventaris" &&
      asset.assignedEmployeeId === employeeId,
  )
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((asset) => ({
      id: asset.id,
      code: asset.code,
      name: asset.name,
      categoryName: asset.categoryName,
      location: asset.location,
      assignedAt: asset.assignedAt,
      status: asset.status,
    }));

  const activeLoans = DEMO_ASSET_LOANS.filter(
    (loan) =>
      loan.employeeId === employeeId &&
      (loan.status === "dipinjam" || loan.status === "terlambat"),
  )
    .sort((a, b) => a.dateDue.localeCompare(b.dateDue))
    .map((loan) => ({
      id: loan.id,
      loanNo: loan.loanNo,
      assetId: loan.assetId,
      assetCode: loan.assetCode,
      assetName: loan.assetName,
      dateBorrow: loan.dateBorrow,
      dateDue: loan.dateDue,
      status:
        loan.status === "terlambat"
          ? ("terlambat" as const)
          : ("dipinjam" as const),
    }));

  const activeSubscriptionSeats = DEMO_SUBSCRIPTION_SEATS.filter(
    (seat) => seat.employeeId === employeeId && seat.status === "active",
  )
    .map((seat) => {
      const sub = DEMO_SOFTWARE_SUBSCRIPTIONS.find(
        (s) => s.id === seat.subscriptionId,
      );
      return {
        id: seat.id,
        subscriptionId: seat.subscriptionId,
        subscriptionName: sub?.name ?? "Langganan SaaS",
        vendor: sub?.vendor ?? "-",
        category: sub?.category ?? "-",
        accountEmail: seat.accountEmail,
        assignedAt: seat.assignedAt,
      };
    })
    .sort((a, b) => a.subscriptionName.localeCompare(b.subscriptionName));

  return {
    employeeId,
    permanentAssets,
    activeLoans,
    activeSubscriptionSeats,
    totalClearanceItems:
      permanentAssets.length +
      activeLoans.length +
      activeSubscriptionSeats.length,
  };
}

export function getDemoOffboardingWorkload(
  employeeId: string,
): OffboardingWorkloadSummary {
  const activeAssetLoansCount = DEMO_ASSET_LOANS.filter(
    (loan) =>
      loan.employeeId === employeeId &&
      (loan.status === "dipinjam" || loan.status === "terlambat"),
  ).length;

  const permanentInventoryAssetsCount = DEMO_ASSETS.filter(
    (asset) =>
      asset.allocationMode === "inventaris" &&
      asset.assignedEmployeeId === employeeId,
  ).length;

  const activeSubscriptionSeatsCount = DEMO_SUBSCRIPTION_SEATS.filter(
    (seat) => seat.employeeId === employeeId && seat.status === "active",
  ).length;

  const pendingOwnRequestsCount = DEMO_HR_REQUESTS.filter(
    (req) =>
      req.requesterId === employeeId &&
      (req.status === "draft" ||
        req.status === "waiting_lead" ||
        req.status === "pending_hr"),
  ).length;

  const pendingLeadApprovalsCount = DEMO_HR_REQUESTS.filter(
    (req) => req.currentLeadId === employeeId && req.status === "waiting_lead",
  ).length;

  const directSubordinatesCount = DEMO_EMPLOYEES.filter(
    (emp) => emp.managerId === employeeId && emp.status === "active",
  ).length;

  const assignedOpenTicketsCount = DEMO_TICKETS.filter(
    (ticket) =>
      ticket.assigneeId === employeeId &&
      (ticket.status === "open" ||
        ticket.status === "in_progress" ||
        ticket.status === "waiting"),
  ).length;

  return {
    activeAssetLoansCount,
    permanentInventoryAssetsCount,
    activeSubscriptionSeatsCount,
    pendingOwnRequestsCount,
    pendingLeadApprovalsCount,
    directSubordinatesCount,
    assignedOpenTicketsCount,
  };
}

export function getDemoEmployeeDetail(
  employeeId: string,
): EmployeeDetailBundle | null {
  const emp = EMPLOYEE_BY_ID.get(employeeId);
  if (!emp) {
    return null;
  }

  const dept = DEPARTMENT_BY_ID.get(emp.departmentId);
  const histories: EmploymentHistoryRecord[] = [
    {
      id: `80000000-0000-4000-8000-${emp.id.slice(-12)}`,
      periodNo: 1,
      departmentCode: dept?.code ?? "WH",
      departmentName: dept?.name ?? "-",
      jobTitle: emp.jobTitle,
      joinDate: emp.currentJoinDate,
      endDate: emp.exitDate,
      exitType: emp.status === "active" ? null : emp.status,
      exitReason: emp.exitReason,
      rehireEligible: emp.rehireEligible,
    },
  ];

  const empLoans = DEMO_ASSET_LOANS.filter((l) => l.employeeId === employeeId);
  const lateLoans = empLoans.filter(
    (l) => l.status === "terlambat" || (l.lateDaysSnapshot ?? 0) > 0,
  );
  const totalFines = empLoans.reduce(
    (sum, l) => sum + (l.fineAmountSnapshot ?? 0),
    0,
  );

  return {
    employee: {
      ...toEmployeeListItem(emp),
      erpEmployeeId: emp.erpEmployeeId,
      exitReason: emp.exitReason,
      hrNotes: emp.hrNotes,
    },
    histories,
    workload: getDemoOffboardingWorkload(employeeId),
    clearance: getDemoEmployeeOffboardingClearance(employeeId),
    trackRecord: {
      totalAssetLoans: empLoans.length,
      lateAssetLoansCount: lateLoans.length,
      totalFineAmount: totalFines,
      totalHrRequests: DEMO_HR_REQUESTS.filter(
        (r) => r.requesterId === employeeId,
      ).length,
      totalTicketsReported: DEMO_TICKETS.filter(
        (t) => t.reporterId === employeeId,
      ).length,
    },
  };
}

export function getDemoApprovalRules(): ApprovalRuleRecord[] {
  return DEMO_APPROVAL_RULES.map((r) => ({ ...r }));
}

export function getDemoAnalyticsDataset() {
  const departments = DEMO_DEPARTMENTS.map((d) => ({
    id: d.id,
    code: d.code,
    name: d.name,
    isActive: d.isActive,
  }));

  const hrRequests = DEMO_HR_REQUESTS.map((req) => {
    const emp = EMPLOYEE_BY_ID.get(req.requesterId);
    const dept = DEPARTMENT_BY_ID.get(req.departmentId);
    return {
      id: req.id,
      requestNo: req.requestNo,
      type: req.type,
      status: req.status,
      requesterId: req.requesterId,
      requesterNik: req.requesterNik,
      requesterName: req.requesterName,
      requesterContractType: emp?.contractType ?? "pkwt",
      departmentId: req.departmentId,
      departmentCode: dept?.code ?? "WH",
      departmentName: dept?.name ?? req.departmentName,
      escalatedFromLead: req.escalatedFromLead,
      rejectReason: req.rejectReason,
      payload: { ...req.payload } as Record<string, unknown>,
      submittedAt: req.submittedAt,
      createdAt: req.createdAt,
    };
  });

  const assets = DEMO_ASSETS.map((a) => ({
    id: a.id,
    code: a.code,
    name: a.name,
    categoryId: a.categoryId || null,
    categoryName: a.categoryName,
    status: a.status,
  }));

  const assetLoans = DEMO_ASSET_LOANS.map((loan) => {
    const emp = EMPLOYEE_BY_ID.get(loan.employeeId);
    const dept = emp ? DEPARTMENT_BY_ID.get(emp.departmentId) : undefined;
    return {
      id: loan.id,
      loanNo: loan.loanNo,
      assetId: loan.assetId,
      assetCode: loan.assetCode,
      assetName: loan.assetName,
      categoryId: loan.categoryId || null,
      categoryName: loan.categoryName,
      employeeId: loan.employeeId,
      borrowerNik: loan.borrowerNik,
      borrowerName: loan.borrowerName,
      departmentId: emp?.departmentId ?? DEPT_WH_ID,
      departmentCode: dept?.code ?? "WH",
      departmentName: dept?.name ?? loan.borrowerDepartment,
      dateBorrow: loan.dateBorrow,
      dateDue: loan.dateDue,
      dateReturn: loan.dateReturn ?? null,
      status: loan.status,
      dailyFineSnapshot: loan.dailyFineSnapshot,
      lateDaysSnapshot: loan.lateDaysSnapshot,
      fineAmountSnapshot: loan.fineAmountSnapshot,
      notes: loan.notes,
    };
  });

  const tickets = DEMO_TICKETS.map((t) => ({
    id: t.id,
    ticketNo: t.ticketNo,
    reporterId: t.reporterId,
    reporterNik: t.reporterNik,
    reporterName: t.reporterName,
    sourceDepartmentId: t.sourceDepartmentId,
    sourceDepartmentCode: t.sourceDepartmentCode,
    sourceDepartmentName: t.sourceDepartmentName,
    targetDepartmentId: t.targetDepartmentId,
    targetDepartmentCode: t.targetDepartmentCode,
    targetDepartmentName: t.targetDepartmentName,
    assigneeNik: t.assigneeNik,
    assigneeName: t.assigneeName,
    category: t.category,
    priority: t.priority,
    status: t.status,
    title: t.title,
    erpRefNumber: t.erpRefNumber,
    slaDueAt: t.slaDueAt,
    resolvedAt: t.resolvedAt,
    closedAt: t.closedAt,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  }));

  return {
    departments,
    hrRequests,
    assetCategories: getDemoAssetCategories(),
    assets,
    assetLoans,
    tickets,
  };
}

// ============================================================================
// 8. ACTIVITY LOG & RECORD CHATTER FIXTURES (v1.3)
// ============================================================================

export interface DemoRecordNoteFixture {
  id: string;
  entityType: ChatterEntityType;
  entityId: string;
  authorId: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
}

export const DEMO_RECORD_NOTES: readonly DemoRecordNoteFixture[] = [
  // Assets
  {
    id: "90000000-0000-4000-8000-000000000001",
    entityType: "asset",
    entityId: AST_008_ID,
    authorId: EMP_HRG001_ID,
    body: "Lampu proyektor sudah dicek normal, tas pelindung & kabel HDMI 5m siap dipakai lintas divisi.",
    isInternal: false,
    createdAt: "2026-12-21T08:15:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000002",
    entityType: "asset",
    entityId: AST_001_ID,
    authorId: EMP_HRG001_ID,
    body: "Cradle USB & baterai cadangan disertakan dalam kotak pelindung nomor 01.",
    isInternal: false,
    createdAt: "2026-12-14T08:10:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000003",
    entityType: "asset",
    entityId: AST_001_ID,
    authorId: EMP_HRG001_ID,
    body: "Catatan internal GA: cek kondisi pin konektor cradle saat unit dikembalikan dari stok opname gudang.",
    isInternal: true,
    createdAt: "2026-12-23T03:00:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000004",
    entityType: "asset",
    entityId: AST_002_ID,
    authorId: EMP_ADM001_ID,
    body: "Image OS lapangan & sertifikat VPN gudang telah diperbarui pada pemeliharaan rutin Desember.",
    isInternal: false,
    createdAt: "2026-12-20T09:30:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000005",
    entityType: "asset",
    entityId: AST_007_ID,
    authorId: EMP_HRG001_ID,
    body: "Menunggu konfirmasi estimasi penggantian printhead thermal dari vendor servis resmi.",
    isInternal: true,
    createdAt: "2026-12-18T12:00:00.000Z",
  },

  // Asset Loans
  {
    id: "90000000-0000-4000-8000-000000000006",
    entityType: "asset_loan",
    entityId: "32000000-0000-4000-8000-000000000003",
    authorId: EMP_KRY001_ID,
    body: "Unit scanner masih dipakai merampungkan verifikasi stok rak D sampai akhir shift sore.",
    isInternal: false,
    createdAt: "2026-12-28T06:30:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000007",
    entityType: "asset_loan",
    entityId: "32000000-0000-4000-8000-000000000003",
    authorId: EMP_SPV001_ID,
    body: "Segera serahkan kembali ke loket GA begitu rekap rak D selesai agar tidak menambah hari keterlambatan.",
    isInternal: false,
    createdAt: "2026-12-29T02:00:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000008",
    entityType: "asset_loan",
    entityId: "32000000-0000-4000-8000-000000000003",
    authorId: EMP_HRG001_ID,
    body: "Perhitungan akhir denda keterlambatan akan dikunci saat berita acara serah terima fisik ditandatangani.",
    isInternal: true,
    createdAt: "2026-12-29T04:15:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000009",
    entityType: "asset_loan",
    entityId: "32000000-0000-4000-8000-000000000001",
    authorId: EMP_SPV001_ID,
    body: "Mohon disiapkan bersama stylus & pelindung karet untuk jadwal audit awal tahun.",
    isInternal: false,
    createdAt: "2026-12-28T09:30:00.000Z",
  },

  // HR Requests & Approvals
  {
    id: "90000000-0000-4000-8000-000000000010",
    entityType: "request",
    entityId: "40000000-0000-4000-8000-000000000001",
    authorId: EMP_KRY001_ID,
    body: "Bukti tangkapan layar nomor antrean pagi Satpas sudah saya lampirkan.",
    isInternal: false,
    createdAt: "2026-12-29T01:40:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000011",
    entityType: "request",
    entityId: "40000000-0000-4000-8000-000000000001",
    authorId: EMP_HRG001_ID,
    body: "Pantauan SLA HR: ingatkan Supervisor Gudang sebelum batas eskalasi sore ini.",
    isInternal: true,
    createdAt: "2026-12-29T03:45:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000012",
    entityType: "request",
    entityId: "40000000-0000-4000-8000-000000000004",
    authorId: EMP_SPV001_ID,
    body: "Target penyelesaian perhitungan rak A–D telah diverifikasi sesuai jadwal cut-off gudang.",
    isInternal: false,
    createdAt: "2026-12-27T05:35:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000013",
    entityType: "request",
    entityId: "40000000-0000-4000-8000-000000000004",
    authorId: EMP_HRG001_ID,
    body: "Verifikasi payroll: snapshot tarif lembur PKWTT cocok dengan kebijakan aktif periode Desember.",
    isInternal: true,
    createdAt: "2026-12-28T02:10:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000014",
    entityType: "request",
    entityId: "40000000-0000-4000-8000-000000000005",
    authorId: EMP_HRG001_ID,
    body: "Log tim IT mengonfirmasi unit mesin fingerprint gerbang operasi sempat terputus jaringan pukul 07:45–08:20 WIB.",
    isInternal: true,
    createdAt: "2026-12-27T07:15:00.000Z",
  },

  // Tickets
  {
    id: "90000000-0000-4000-8000-000000000015",
    entityType: "ticket",
    entityId: "50000000-0000-4000-8000-000000000001",
    authorId: EMP_KRY002_ID,
    body: "Port PoE switch koridor B sudah di-reset dan konektor RJ45 diganti baru; uji ping stabil 0% packet loss.",
    isInternal: false,
    createdAt: "2026-12-29T08:05:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000016",
    entityType: "ticket",
    entityId: "50000000-0000-4000-8000-000000000001",
    authorId: EMP_ADM001_ID,
    body: "Catatan internal IT/GA: siapkan unit Access Point cadangan dari rak server lantai 2 jika terjadi drop tegangan lagi.",
    isInternal: true,
    createdAt: "2026-12-29T08:20:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000017",
    entityType: "ticket",
    entityId: "50000000-0000-4000-8000-000000000002",
    authorId: EMP_HRG001_ID,
    body: "Teknisi vendor pintu industri terkonfirmasi masuk jadwal kunjungan lapangan siang ini.",
    isInternal: false,
    createdAt: "2026-12-28T06:15:00.000Z",
  },

  // Employees
  {
    id: "90000000-0000-4000-8000-000000000018",
    entityType: "employee",
    entityId: EMP_KRY001_ID,
    authorId: EMP_SPV001_ID,
    body: "Telah mengikuti penyegaran SOP K3 jalur forklift & penataan palet gudang pusat.",
    isInternal: false,
    createdAt: "2026-11-10T04:00:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000019",
    entityType: "employee",
    entityId: EMP_KRY001_ID,
    authorId: EMP_HRG001_ID,
    body: "Arsip internal HR: evaluasi disiplin semester II sangat baik, salinan sertifikat K3 tersimpan di map HR-WH-001.",
    isInternal: true,
    createdAt: "2026-12-05T03:30:00.000Z",
  },
  {
    id: "90000000-0000-4000-8000-000000000020",
    entityType: "employee",
    entityId: EMP_KRY015_ID,
    authorId: EMP_HRG001_ID,
    body: "Exit clearance & pengembalian seluruh inventaris lapangan telah selesai tanpa tunggakan.",
    isInternal: true,
    createdAt: "2026-10-31T08:30:00.000Z",
  },
];

const DEMO_EPHEMERAL_IDS: Readonly<Record<ChatterEntityType, string>> = {
  request: "00000000-0000-4000-8000-000000009901",
  ticket: "00000000-0000-4000-8000-000000009903",
  asset_loan: "00000000-0000-4000-8000-000000009905",
  asset: "00000000-0000-4000-8000-000000009906",
  employee: "00000000-0000-4000-8000-000000009907",
};

export function getDemoChatterEntityTarget(
  entityType: ChatterEntityType,
  entityId: string,
  actor?: { id: string; departmentId: string },
): EntityAuthorizationTarget | null {
  switch (entityType) {
    case "asset": {
      const asset = DEMO_ASSETS.find((item) => item.id === entityId);
      if (asset) {
        return { entityType: "asset", id: asset.id };
      }
      if (entityId === DEMO_EPHEMERAL_IDS.asset) {
        return { entityType: "asset", id: entityId };
      }
      return null;
    }
    case "asset_loan": {
      const loan = DEMO_ASSET_LOANS.find((item) => item.id === entityId);
      if (loan) {
        const borrower = EMPLOYEE_BY_ID.get(loan.employeeId);
        return {
          entityType: "asset_loan",
          id: loan.id,
          employeeId: loan.employeeId,
          borrowerDepartmentId: borrower?.departmentId ?? DEPT_WH_ID,
          borrowerManagerId: borrower?.managerId ?? null,
        };
      }
      if (entityId === DEMO_EPHEMERAL_IDS.asset_loan && actor) {
        return {
          entityType: "asset_loan",
          id: entityId,
          employeeId: actor.id,
          borrowerDepartmentId: actor.departmentId,
          borrowerManagerId: null,
        };
      }
      return null;
    }
    case "request": {
      const req = DEMO_HR_REQUESTS.find((item) => item.id === entityId);
      if (req) {
        return {
          entityType: "request",
          id: req.id,
          requesterId: req.requesterId,
          departmentId: req.departmentId,
          currentLeadId: req.currentLeadId,
        };
      }
      if (entityId === DEMO_EPHEMERAL_IDS.request && actor) {
        return {
          entityType: "request",
          id: entityId,
          requesterId: actor.id,
          departmentId: actor.departmentId,
          currentLeadId: null,
        };
      }
      return null;
    }
    case "ticket": {
      const ticket = DEMO_TICKETS.find((item) => item.id === entityId);
      if (ticket) {
        return {
          entityType: "ticket",
          id: ticket.id,
          reporterId: ticket.reporterId,
          assigneeId: ticket.assigneeId,
          sourceDepartmentId: ticket.sourceDepartmentId,
          targetDepartmentId: ticket.targetDepartmentId,
        };
      }
      if (entityId === DEMO_EPHEMERAL_IDS.ticket && actor) {
        return {
          entityType: "ticket",
          id: entityId,
          reporterId: actor.id,
          assigneeId: null,
          sourceDepartmentId: actor.departmentId,
          targetDepartmentId: actor.departmentId,
        };
      }
      return null;
    }
    case "employee": {
      const emp = EMPLOYEE_BY_ID.get(entityId);
      if (emp) {
        return {
          entityType: "employee",
          id: emp.id,
          departmentId: emp.departmentId,
          managerId: emp.managerId,
        };
      }
      return null;
    }
  }
}

export function getDemoRecordNotes(
  entityType: ChatterEntityType,
  entityId: string,
  includeInternal: boolean,
): RawChatterNoteRecord[] {
  return DEMO_RECORD_NOTES.filter(
    (note) =>
      note.entityType === entityType &&
      note.entityId === entityId &&
      (includeInternal || !note.isInternal),
  ).map((note) => {
    const author = EMPLOYEE_BY_ID.get(note.authorId);
    return {
      id: note.id,
      entityType: note.entityType,
      entityId: note.entityId,
      authorId: note.authorId,
      authorNik: author?.nik ?? null,
      authorName: author?.fullName ?? "Karyawan SERAK",
      authorRole: author?.role ?? "employee",
      body: note.body,
      isInternal: note.isInternal,
      createdAt: note.createdAt,
    };
  });
}

export function getDemoRecordAuditLogs(
  entityType: ChatterEntityType,
  entityId: string,
): RawChatterAuditRecord[] {
  const hrActor = EMPLOYEE_BY_ID.get(EMP_HRG001_ID)!;
  const adminActor = EMPLOYEE_BY_ID.get(EMP_ADM001_ID)!;

  if (entityType === "asset") {
    const asset = DEMO_ASSETS.find((item) => item.id === entityId);
    if (!asset) {
      return [];
    }
    const items: RawChatterAuditRecord[] = [
      {
        id: `demo-audit-asset-create-${asset.id}`,
        entityType: "assets",
        entityId: asset.id,
        action: "ASSET_CREATE",
        actorEmployeeId: adminActor.id,
        actorNik: adminActor.nik,
        actorName: adminActor.fullName,
        actorRole: adminActor.role,
        beforeData: null,
        afterData: {
          code: asset.code,
          name: asset.name,
          status: "tersedia",
        },
        createdAt: asset.createdAt,
      },
    ];
    if (asset.status === "rusak") {
      items.push({
        id: `demo-audit-asset-update-${asset.id}`,
        entityType: "assets",
        entityId: asset.id,
        action: "ASSET_UPDATE",
        actorEmployeeId: hrActor.id,
        actorNik: hrActor.nik,
        actorName: hrActor.fullName,
        actorRole: hrActor.role,
        beforeData: { status: "tersedia" },
        afterData: {
          code: asset.code,
          status: "rusak",
          conditionNote: asset.conditionNote,
        },
        createdAt: asset.updatedAt,
      });
    }
    return items;
  }

  if (entityType === "asset_loan") {
    const loan = DEMO_ASSET_LOANS.find((item) => item.id === entityId);
    if (!loan) {
      return [];
    }
    const borrower = EMPLOYEE_BY_ID.get(loan.employeeId);
    const items: RawChatterAuditRecord[] = [
      {
        id: `demo-audit-loan-create-${loan.id}`,
        entityType: "asset_loans",
        entityId: loan.id,
        action: "ASSET_LOAN_DRAFT_CREATE",
        actorEmployeeId: loan.employeeId,
        actorNik: borrower?.nik ?? loan.borrowerNik,
        actorName: borrower?.fullName ?? loan.borrowerName,
        actorRole: borrower?.role ?? "employee",
        beforeData: null,
        afterData: {
          loanNo: loan.loanNo,
          assetCode: loan.assetCode,
          dateBorrow: loan.dateBorrow,
          dateDue: loan.dateDue,
          status: "draft",
        },
        createdAt: loan.createdAt,
      },
    ];

    if (loan.status !== "draft" && loan.status !== "dibatalkan") {
      const approveTime = new Date(
        new Date(loan.createdAt).getTime() + 15 * 60_000,
      ).toISOString();
      items.push({
        id: `demo-audit-loan-approve-${loan.id}`,
        entityType: "asset_loans",
        entityId: loan.id,
        action: "ASSET_LOAN_APPROVE",
        actorEmployeeId: hrActor.id,
        actorNik: hrActor.nik,
        actorName: loan.confirmedByName ?? hrActor.fullName,
        actorRole: hrActor.role,
        beforeData: { loanStatus: "draft" },
        afterData: { loanNo: loan.loanNo, loanStatus: "dipinjam" },
        createdAt: approveTime,
      });
    }

    if (loan.status === "dikembalikan" && loan.returnedAt) {
      items.push({
        id: `demo-audit-loan-return-${loan.id}`,
        entityType: "asset_loans",
        entityId: loan.id,
        action: "ASSET_LOAN_RETURN",
        actorEmployeeId: hrActor.id,
        actorNik: hrActor.nik,
        actorName: loan.returnedByName ?? hrActor.fullName,
        actorRole: hrActor.role,
        beforeData: { loanStatus: "dipinjam" },
        afterData: {
          loanNo: loan.loanNo,
          loanStatus: "dikembalikan",
          lateDaysSnapshot: loan.lateDaysSnapshot ?? 0,
          fineAmountSnapshot: loan.fineAmountSnapshot ?? 0,
        },
        createdAt: loan.returnedAt,
      });
    }

    return items;
  }

  if (entityType === "request") {
    const req = DEMO_HR_REQUESTS.find((item) => item.id === entityId);
    if (!req) {
      return [];
    }
    const requester = EMPLOYEE_BY_ID.get(req.requesterId);

    if (req.approvalHistory.length === 0) {
      return [
        {
          id: `demo-audit-req-init-${req.id}`,
          entityType: "hr_request",
          entityId: req.id,
          action:
            req.status === "draft"
              ? "HR_REQUEST_DRAFT_CREATED"
              : "HR_REQUEST_SUBMITTED",
          actorEmployeeId: req.requesterId,
          actorNik: requester?.nik ?? req.requesterNik,
          actorName: requester?.fullName ?? req.requesterName,
          actorRole: requester?.role ?? "employee",
          beforeData: null,
          afterData: {
            requestNo: req.requestNo,
            type: req.type,
            status: req.status,
          },
          createdAt: req.submittedAt ?? req.createdAt,
        },
      ];
    }

    return req.approvalHistory.map((step) => {
      const matchedActor = DEMO_EMPLOYEES.find(
        (emp) => emp.fullName === step.actorName,
      );
      let actionCode = "HR_REQUEST_SUBMITTED";
      if (step.action === "approve") {
        actionCode =
          step.stepLevel === 1
            ? "HR_REQUEST_APPROVED_L1"
            : "HR_REQUEST_APPROVED_FINAL";
      } else if (step.action === "reject") {
        actionCode = "HR_REQUEST_REJECTED";
      } else if (step.action === "escalate") {
        actionCode = "HR_REQUEST_ESCALATED";
      } else if (step.action === "cancel") {
        actionCode = "HR_REQUEST_CANCELLED";
      }

      return {
        id: `demo-audit-req-step-${step.id}`,
        entityType: "hr_request",
        entityId: req.id,
        action: actionCode,
        actorEmployeeId: matchedActor?.id ?? null,
        actorNik: matchedActor?.nik ?? null,
        actorName: step.actorName,
        actorRole: matchedActor?.role ?? null,
        beforeData: null,
        afterData: {
          requestNo: req.requestNo,
          note: step.note,
        },
        createdAt: step.createdAt,
      };
    });
  }

  if (entityType === "ticket") {
    const ticket = DEMO_TICKETS.find((item) => item.id === entityId);
    if (!ticket) {
      return [];
    }
    const reporter = EMPLOYEE_BY_ID.get(ticket.reporterId);
    const assignee = ticket.assigneeId
      ? EMPLOYEE_BY_ID.get(ticket.assigneeId)
      : null;

    const items: RawChatterAuditRecord[] = [
      {
        id: `demo-audit-tkt-create-${ticket.id}`,
        entityType: "ticket",
        entityId: ticket.id,
        action: "TICKET_CREATED",
        actorEmployeeId: ticket.reporterId,
        actorNik: reporter?.nik ?? ticket.reporterNik,
        actorName: reporter?.fullName ?? ticket.reporterName,
        actorRole: reporter?.role ?? "employee",
        beforeData: null,
        afterData: {
          ticketNo: ticket.ticketNo,
          priority: ticket.priority,
          status: "open",
        },
        createdAt: ticket.createdAt,
      },
    ];

    if (ticket.status !== "open" || ticket.erpRefNumber) {
      const updateTime = new Date(
        new Date(ticket.createdAt).getTime() + 20 * 60_000,
      ).toISOString();
      items.push({
        id: `demo-audit-tkt-update-${ticket.id}`,
        entityType: "ticket",
        entityId: ticket.id,
        action: "TICKET_UPDATED",
        actorEmployeeId: assignee?.id ?? adminActor.id,
        actorNik: assignee?.nik ?? adminActor.nik,
        actorName: assignee?.fullName ?? adminActor.fullName,
        actorRole: assignee?.role ?? adminActor.role,
        beforeData: { status: "open" },
        afterData: {
          status: ticket.status,
          erpRefNumber: ticket.erpRefNumber,
        },
        createdAt: updateTime,
      });
    }

    for (const comment of ticket.comments) {
      const commentAuthor = EMPLOYEE_BY_ID.get(comment.authorId);
      items.push({
        id: `demo-audit-tkt-comment-${comment.id}`,
        entityType: "ticket",
        entityId: ticket.id,
        action: "TICKET_COMMENT_ADDED",
        actorEmployeeId: comment.authorId,
        actorNik: commentAuthor?.nik ?? comment.authorNik,
        actorName: commentAuthor?.fullName ?? comment.authorName,
        actorRole: commentAuthor?.role ?? "employee",
        beforeData: null,
        afterData: { commentId: comment.id },
        createdAt: comment.createdAt,
      });
    }

    return items;
  }

  // employee
  const emp = EMPLOYEE_BY_ID.get(entityId);
  if (!emp) {
    return [];
  }
  const joinTimestamp = `${emp.currentJoinDate}T02:00:00.000Z`;
  const items: RawChatterAuditRecord[] = [
    {
      id: `demo-audit-emp-create-${emp.id}`,
      entityType: "employees",
      entityId: emp.id,
      action: "EMPLOYEE_CREATE",
      actorEmployeeId: hrActor.id,
      actorNik: hrActor.nik,
      actorName: hrActor.fullName,
      actorRole: hrActor.role,
      beforeData: null,
      afterData: {
        nik: emp.nik,
        fullName: emp.fullName,
        role: emp.role,
        status: "active",
      },
      createdAt: joinTimestamp,
    },
  ];

  if (emp.status !== "active" && emp.exitDate) {
    items.push({
      id: `demo-audit-emp-exit-${emp.id}`,
      entityType: "employees",
      entityId: emp.id,
      action:
        emp.status === "frozen" ? "EMPLOYEE_FREEZE" : "EMPLOYEE_OFFBOARD",
      actorEmployeeId: hrActor.id,
      actorNik: hrActor.nik,
      actorName: hrActor.fullName,
      actorRole: hrActor.role,
      beforeData: { status: "active" },
      afterData: { status: emp.status },
      createdAt: `${emp.exitDate}T08:00:00.000Z`,
    });
  }

  return items;
}


// ============================================================================
// 9. LANGGANAN & LISENSI DIGITAL SAAS (v1.5)
// ============================================================================

function addDaysToWibDate(days: number, baseDate: Date = new Date()): string {
  const shifted = new Date(baseDate.getTime() + days * 86_400_000);
  return toWibIsoDate(shifted);
}

const SUB_GWS_ID = "95000000-0000-4000-8000-000000000001";
const SUB_FIGMA_ID = "95000000-0000-4000-8000-000000000002";
const SUB_GITHUB_ID = "95000000-0000-4000-8000-000000000003";
const SUB_SLACK_ID = "95000000-0000-4000-8000-000000000004";

export interface DemoSoftwareSubscriptionFixture {
  id: string;
  name: string;
  vendor: string;
  category: string;
  billingCycle: SubscriptionBillingCycle;
  costPerCycle: number;
  currency: string;
  totalSeats: number;
  renewalOffsetDays: number;
  ownerDepartmentId: string;
  picEmployeeId: string | null;
  status: SubscriptionStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DemoSubscriptionSeatFixture {
  id: string;
  subscriptionId: string;
  employeeId: string;
  accountEmail: string | null;
  status: SubscriptionSeatStatus;
  assignedAt: string;
  revokedAt: string | null;
  revokedById: string | null;
  notes: string | null;
}

export const DEMO_SOFTWARE_SUBSCRIPTIONS: readonly DemoSoftwareSubscriptionFixture[] =
  [
    {
      id: SUB_GWS_ID,
      name: "Google Workspace Business Standard",
      vendor: "Google Cloud",
      category: "Produktivitas & Email",
      billingCycle: "monthly",
      costPerCycle: 2_775_000,
      currency: "IDR",
      totalSeats: 15,
      renewalOffsetDays: 4, // Jatuh tempo H-4 agar badge reminder H-7 langsung terlihat
      ownerDepartmentId: DEPT_IT_ID,
      picEmployeeId: EMP_ADM001_ID,
      status: "active",
      notes: "Email korporat, Drive 2 TB/pengguna, dan Meet operasional.",
      createdAt: "2025-01-15T02:00:00.000Z",
      updatedAt: "2026-12-20T04:00:00.000Z",
    },
    {
      id: SUB_FIGMA_ID,
      name: "Figma Organization",
      vendor: "Figma Inc.",
      category: "Desain & Produk",
      billingCycle: "yearly",
      costPerCycle: 14_400_000,
      currency: "IDR",
      totalSeats: 5,
      renewalOffsetDays: 24,
      ownerDepartmentId: DEPT_IT_ID,
      picEmployeeId: EMP_KRY002_ID,
      status: "active",
      notes: "Lisensi desain UI/UX, SOP visual, dan layout katalog kemasan.",
      createdAt: "2025-03-01T02:00:00.000Z",
      updatedAt: "2026-12-10T04:00:00.000Z",
    },
    {
      id: SUB_GITHUB_ID,
      name: "GitHub Team",
      vendor: "GitHub / Microsoft",
      category: "Engineering & DevOps",
      billingCycle: "monthly",
      costPerCycle: 1_280_000,
      currency: "IDR",
      totalSeats: 8,
      renewalOffsetDays: 16,
      ownerDepartmentId: DEPT_IT_ID,
      picEmployeeId: EMP_ADM001_ID,
      status: "active",
      notes: "Repositori internal SERAK, ERP connector, dan CI/CD Actions.",
      createdAt: "2025-02-10T02:00:00.000Z",
      updatedAt: "2026-12-18T04:00:00.000Z",
    },
    {
      id: SUB_SLACK_ID,
      name: "Slack Pro",
      vendor: "Salesforce / Slack",
      category: "Komunikasi Tim",
      billingCycle: "quarterly",
      costPerCycle: 4_500_000,
      currency: "IDR",
      totalSeats: 12,
      renewalOffsetDays: 42,
      ownerDepartmentId: DEPT_WH_ID,
      picEmployeeId: EMP_SPV001_ID,
      status: "active",
      notes: "Koordinasi shift gudang, alert stok kritis, dan integrasi webhook.",
      createdAt: "2025-04-01T02:00:00.000Z",
      updatedAt: "2026-12-15T04:00:00.000Z",
    },
  ];

export const DEMO_SUBSCRIPTION_SEATS: readonly DemoSubscriptionSeatFixture[] = [
  // Google Workspace Business Standard
  {
    id: "96000000-0000-4000-8000-000000000001",
    subscriptionId: SUB_GWS_ID,
    employeeId: EMP_KRY001_ID,
    accountEmail: "operator.wh@serak.local",
    status: "active",
    assignedAt: "2025-01-20T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: "Akun email & Google Sheet laporan stok harian gudang.",
  },
  {
    id: "96000000-0000-4000-8000-000000000002",
    subscriptionId: SUB_GWS_ID,
    employeeId: EMP_SPV001_ID,
    accountEmail: "spv.wh@serak.local",
    status: "active",
    assignedAt: "2025-01-15T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: null,
  },
  {
    id: "96000000-0000-4000-8000-000000000003",
    subscriptionId: SUB_GWS_ID,
    employeeId: EMP_HRG001_ID,
    accountEmail: "hr@serak.local",
    status: "active",
    assignedAt: "2025-01-15T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: null,
  },
  {
    id: "96000000-0000-4000-8000-000000000004",
    subscriptionId: SUB_GWS_ID,
    employeeId: EMP_ADM001_ID,
    accountEmail: "admin@serak.local",
    status: "active",
    assignedAt: "2025-01-15T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: "Super Admin console Google Workspace.",
  },
  {
    id: "96000000-0000-4000-8000-000000000005",
    subscriptionId: SUB_GWS_ID,
    employeeId: EMP_KRY002_ID,
    accountEmail: "dimas.it@serak.local",
    status: "active",
    assignedAt: "2025-01-18T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: null,
  },
  {
    id: "96000000-0000-4000-8000-000000000006",
    subscriptionId: SUB_GWS_ID,
    employeeId: EMP_KRY015_ID,
    accountEmail: "ardiansyah.ops@serak.local",
    status: "revoked",
    assignedAt: "2025-02-01T03:00:00.000Z",
    revokedAt: "2026-10-31T08:15:00.000Z",
    revokedById: EMP_HRG001_ID,
    notes: "Dicabut saat offboarding resign Oktober 2026.",
  },

  // Slack Pro (milik divisi WH)
  {
    id: "96000000-0000-4000-8000-000000000007",
    subscriptionId: SUB_SLACK_ID,
    employeeId: EMP_KRY001_ID,
    accountEmail: "operator.wh@serak.local",
    status: "active",
    assignedAt: "2025-04-05T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: "Channel #gudang-shift & #alert-bongkar-muat.",
  },
  {
    id: "96000000-0000-4000-8000-000000000008",
    subscriptionId: SUB_SLACK_ID,
    employeeId: EMP_SPV001_ID,
    accountEmail: "spv.wh@serak.local",
    status: "active",
    assignedAt: "2025-04-01T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: "Workspace Owner kanal Warehouse.",
  },
  {
    id: "96000000-0000-4000-8000-000000000009",
    subscriptionId: SUB_SLACK_ID,
    employeeId: EMP_KRY007_ID,
    accountEmail: "fajar.wh@serak.local",
    status: "active",
    assignedAt: "2025-10-16T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: null,
  },
  {
    id: "96000000-0000-4000-8000-000000000010",
    subscriptionId: SUB_SLACK_ID,
    employeeId: EMP_KRY005_ID,
    accountEmail: "agus.ops@serak.local",
    status: "active",
    assignedAt: "2025-05-01T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: null,
  },

  // GitHub Team
  {
    id: "96000000-0000-4000-8000-000000000011",
    subscriptionId: SUB_GITHUB_ID,
    employeeId: EMP_ADM001_ID,
    accountEmail: "admin@serak.local",
    status: "active",
    assignedAt: "2025-02-10T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: "Org owner.",
  },
  {
    id: "96000000-0000-4000-8000-000000000012",
    subscriptionId: SUB_GITHUB_ID,
    employeeId: EMP_KRY002_ID,
    accountEmail: "dimas.it@serak.local",
    status: "active",
    assignedAt: "2025-02-12T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: null,
  },

  // Figma Organization
  {
    id: "96000000-0000-4000-8000-000000000013",
    subscriptionId: SUB_FIGMA_ID,
    employeeId: EMP_ADM001_ID,
    accountEmail: "admin@serak.local",
    status: "active",
    assignedAt: "2025-03-01T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: null,
  },
  {
    id: "96000000-0000-4000-8000-000000000014",
    subscriptionId: SUB_FIGMA_ID,
    employeeId: EMP_KRY002_ID,
    accountEmail: "dimas.it@serak.local",
    status: "active",
    assignedAt: "2025-03-02T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: null,
  },
  {
    id: "96000000-0000-4000-8000-000000000015",
    subscriptionId: SUB_FIGMA_ID,
    employeeId: EMP_HRG001_ID,
    accountEmail: "hr@serak.local",
    status: "active",
    assignedAt: "2025-03-05T03:00:00.000Z",
    revokedAt: null,
    revokedById: null,
    notes: "Editor materi pengumuman & SOP internal.",
  },
];

export function getDemoSubscriptionsWorkspace(
  actor: ActiveEmployeeSession,
  now: Date = new Date(),
): SubscriptionsWorkspaceBundle {
  // 1. Employee: strictly self active seats ONLY (anti-IDOR, zero cost leak)
  if (actor.role === "employee") {
    const mySeats: MySubscriptionSeatItem[] = DEMO_SUBSCRIPTION_SEATS.filter(
      (seat) => seat.employeeId === actor.id && seat.status === "active",
    )
      .map((seat) => {
        const sub = DEMO_SOFTWARE_SUBSCRIPTIONS.find(
          (s) => s.id === seat.subscriptionId,
        )!;
        return {
          seatId: seat.id,
          subscriptionId: sub.id,
          subscriptionName: sub.name,
          vendor: sub.vendor,
          category: sub.category,
          subscriptionStatus: sub.status,
          accountEmail: seat.accountEmail,
          assignedAt: seat.assignedAt,
          notes: seat.notes,
        };
      })
      .sort((a, b) => a.subscriptionName.localeCompare(b.subscriptionName));

    return {
      accessMode: "self",
      subscriptions: [],
      mySeats,
      departmentTeamSeats: [],
      summary: null,
    };
  }

  const isManager = actor.role === "admin" || actor.role === "hr_ga";
  const visibleSubs = isManager
    ? DEMO_SOFTWARE_SUBSCRIPTIONS
    : DEMO_SOFTWARE_SUBSCRIPTIONS.filter(
        (sub) => sub.ownerDepartmentId === actor.departmentId,
      );

  const subscriptions: SoftwareSubscriptionRecord[] = visibleSubs
    .map((sub) => {
      const dept = DEPARTMENT_BY_ID.get(sub.ownerDepartmentId);
      const pic = sub.picEmployeeId
        ? EMPLOYEE_BY_ID.get(sub.picEmployeeId)
        : null;
      const renewalDate = addDaysToWibDate(sub.renewalOffsetDays, now);
      const seats: SubscriptionSeatRecord[] = DEMO_SUBSCRIPTION_SEATS.filter(
        (seat) =>
          seat.subscriptionId === sub.id &&
          (isManager || seat.status === "active"),
      ).map((seat) => {
        const emp = EMPLOYEE_BY_ID.get(seat.employeeId);
        const empDept = emp ? DEPARTMENT_BY_ID.get(emp.departmentId) : null;
        const revoker = seat.revokedById
          ? EMPLOYEE_BY_ID.get(seat.revokedById)
          : null;
        return {
          id: seat.id,
          subscriptionId: seat.subscriptionId,
          employeeId: seat.employeeId,
          employeeNik: emp?.nik ?? "-",
          employeeName: emp?.fullName ?? "Karyawan",
          employeeDepartmentCode: empDept?.code ?? "-",
          employeeDepartmentName: empDept?.name ?? "-",
          accountEmail: seat.accountEmail,
          status: seat.status,
          assignedAt: seat.assignedAt,
          revokedAt: seat.revokedAt,
          revokedByName: revoker?.fullName ?? null,
          notes: seat.notes,
        };
      });

      const activeSeatsCount = seats.filter(
        (s) => s.status === "active",
      ).length;

      return {
        id: sub.id,
        name: sub.name,
        vendor: sub.vendor,
        category: sub.category,
        billingCycle: sub.billingCycle,
        costPerCycle: sub.costPerCycle,
        monthlyCostEstimate: normalizeMonthlyCostIdr(
          sub.costPerCycle,
          sub.billingCycle,
        ),
        currency: sub.currency,
        totalSeats: sub.totalSeats,
        activeSeatsCount,
        renewalDate,
        renewalStatus: getSubscriptionRenewalStatus(
          renewalDate,
          now,
          sub.status,
        ),
        ownerDepartmentId: sub.ownerDepartmentId,
        ownerDepartmentCode: dept?.code ?? "-",
        ownerDepartmentName: dept?.name ?? "-",
        picEmployeeId: sub.picEmployeeId,
        picEmployeeName: pic?.fullName ?? null,
        status: sub.status,
        notes: sub.notes,
        seats,
        createdAt: sub.createdAt,
        updatedAt: sub.updatedAt,
      };
    })
    .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));

  let departmentTeamSeats: DepartmentTeamSeatItem[] = [];
  if (actor.role === "lead") {
    departmentTeamSeats = DEMO_SUBSCRIPTION_SEATS.filter((seat) => {
      if (seat.status !== "active") return false;
      const emp = EMPLOYEE_BY_ID.get(seat.employeeId);
      return emp?.departmentId === actor.departmentId;
    })
      .map((seat) => {
        const sub = DEMO_SOFTWARE_SUBSCRIPTIONS.find(
          (s) => s.id === seat.subscriptionId,
        )!;
        const emp = EMPLOYEE_BY_ID.get(seat.employeeId)!;
        return {
          seatId: seat.id,
          subscriptionId: sub.id,
          subscriptionName: sub.name,
          vendor: sub.vendor,
          category: sub.category,
          employeeId: emp.id,
          employeeNik: emp.nik,
          employeeName: emp.fullName,
          accountEmail: seat.accountEmail,
          assignedAt: seat.assignedAt,
        };
      })
      .sort(
        (a, b) =>
          a.employeeName.localeCompare(b.employeeName) ||
          a.subscriptionName.localeCompare(b.subscriptionName),
      );
  }

  const activeSubs = subscriptions.filter((s) => s.status === "active");
  return {
    accessMode: isManager ? "manage" : "department_readonly",
    subscriptions,
    mySeats: [],
    departmentTeamSeats,
    summary: {
      activeSubscriptionsCount: activeSubs.length,
      usedSeatsCount: activeSubs.reduce((sum, s) => sum + s.activeSeatsCount, 0),
      totalSeatsCount: activeSubs.reduce((sum, s) => sum + s.totalSeats, 0),
      estimatedMonthlyCostIdr: activeSubs.reduce(
        (sum, s) => sum + s.monthlyCostEstimate,
        0,
      ),
      dueSoonCount: activeSubs.filter((s) => s.renewalStatus.isDueSoon).length,
      overdueCount: activeSubs.filter((s) => s.renewalStatus.isOverdue).length,
    },
  };
}
