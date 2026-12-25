import type { UserRole } from "@/shared/constants/roles";

export interface AssetLoanPolicySetting {
  maxLoanDays: number;
  fineEnabled: boolean;
  defaultDailyFine: number;
  gracePeriodDays: number;
}

export interface TicketSlaHoursSetting {
  urgent: number;
  high: number;
  medium: number;
  low: number;
}

export const SYSTEM_SETTING_KEYS = {
  ASSET_LOAN_POLICY: "asset_loan_policy",
  TICKET_SLA_HOURS: "ticket_sla_hours",
} as const;

export const DEFAULT_ASSET_LOAN_POLICY: AssetLoanPolicySetting = {
  maxLoanDays: 7,
  fineEnabled: true,
  defaultDailyFine: 10000,
  gracePeriodDays: 0,
};

export const DEFAULT_TICKET_SLA_HOURS: TicketSlaHoursSetting = {
  urgent: 4,
  high: 24,
  medium: 48,
  low: 120,
};

export interface ApprovalRuleSeed {
  requestType: "permit" | "overtime" | "attendance_fix" | "leave";
  warningAfterMinutes: number;
  escalateAfterMinutes: number;
}

export const DEFAULT_APPROVAL_RULES: readonly ApprovalRuleSeed[] = [
  {
    requestType: "permit",
    warningAfterMinutes: 120, // 2 jam
    escalateAfterMinutes: 240, // 4 jam
  },
  {
    requestType: "overtime",
    warningAfterMinutes: 180, // 3 jam
    escalateAfterMinutes: 360, // 6 jam
  },
  {
    requestType: "attendance_fix",
    warningAfterMinutes: 720, // 12 jam
    escalateAfterMinutes: 1440, // 24 jam
  },
  {
    requestType: "leave",
    warningAfterMinutes: 1440, // 24 jam
    escalateAfterMinutes: 2880, // 48 jam
  },
];

export interface DepartmentSeed {
  code: string;
  name: string;
}

export const SEED_DEPARTMENTS: readonly DepartmentSeed[] = [
  { code: "IT", name: "Information Technology" },
  { code: "HRGA", name: "Human Resources & General Affairs" },
  { code: "WH", name: "Warehouse & Logistics" },
  { code: "OPS", name: "Operations" },
];

export interface AccountSeed {
  nik: string;
  fullName: string;
  email: string | null;
  departmentCode: string;
  role: UserRole;
  jobTitle: string;
  managerNik: string | null;
}

export const SEED_ACCOUNTS: readonly AccountSeed[] = [
  {
    nik: "ADM001",
    fullName: "Admin Sistem SERAK",
    email: "admin@serak.local",
    departmentCode: "IT",
    role: "admin",
    jobTitle: "IT System Administrator",
    managerNik: null,
  },
  {
    nik: "HRG001",
    fullName: "Staf HR & GA",
    email: "hr@serak.local",
    departmentCode: "HRGA",
    role: "hr_ga",
    jobTitle: "HR & GA Specialist",
    managerNik: null,
  },
  {
    nik: "SPV001",
    fullName: "Supervisor Gudang",
    email: "spv.wh@serak.local",
    departmentCode: "WH",
    role: "lead",
    jobTitle: "Warehouse Supervisor",
    managerNik: null,
  },
  {
    nik: "KRY001",
    fullName: "Operator Gudang",
    email: null, // Login via NIK tanpa email kantor
    departmentCode: "WH",
    role: "employee",
    jobTitle: "Warehouse Operator",
    managerNik: "SPV001",
  },
];
