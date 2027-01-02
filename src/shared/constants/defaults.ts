import type { UserRole } from "@/shared/constants/roles";

export const EMPLOYMENT_CONTRACT_TYPES = [
  "harian_lepas",
  "pkwt",
  "pkwtt",
] as const;

export type EmploymentContractType = (typeof EMPLOYMENT_CONTRACT_TYPES)[number];

export const CONTRACT_TYPE_LABELS: Record<EmploymentContractType, string> = {
  harian_lepas: "Harian Lepas",
  pkwt: "PKWT",
  pkwtt: "PKWTT",
};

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

export interface ContractCompensationRule {
  overtimeHourlyRate: number;
  thrBaseWage: number;
  eligibleForAnnualLeave: boolean;
}

export interface HrCompensationPolicySetting {
  annualLeaveMinTenureMonths: number;
  annualLeaveQuotaDays: number;
  thrMinTenureMonths: number;
  thrFullTenureMonths: number;
  payrollCutoffDay: number;
  byContractType: Record<EmploymentContractType, ContractCompensationRule>;
}

export const SYSTEM_SETTING_KEYS = {
  ASSET_LOAN_POLICY: "asset_loan_policy",
  TICKET_SLA_HOURS: "ticket_sla_hours",
  HR_COMPENSATION_POLICY: "hr_compensation_policy",
  ENABLED_MODULES: "enabled_modules",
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

export const DEFAULT_HR_COMPENSATION_POLICY: HrCompensationPolicySetting = {
  annualLeaveMinTenureMonths: 12,
  annualLeaveQuotaDays: 12,
  thrMinTenureMonths: 1,
  thrFullTenureMonths: 12,
  payrollCutoffDay: 30,
  byContractType: {
    harian_lepas: {
      overtimeHourlyRate: 20000,
      thrBaseWage: 3500000,
      eligibleForAnnualLeave: false,
    },
    pkwt: {
      overtimeHourlyRate: 28000,
      thrBaseWage: 5000000,
      eligibleForAnnualLeave: true,
    },
    pkwtt: {
      overtimeHourlyRate: 35000,
      thrBaseWage: 6500000,
      eligibleForAnnualLeave: true,
    },
  },
};

export interface ApprovalRuleSeed {
  requestType: "permit" | "overtime" | "attendance_fix" | "leave";
  warningAfterMinutes: number;
  escalateAfterMinutes: number;
}

export const DEFAULT_APPROVAL_RULES: readonly ApprovalRuleSeed[] = [
  { requestType: "permit", warningAfterMinutes: 120, escalateAfterMinutes: 240 },
  { requestType: "overtime", warningAfterMinutes: 180, escalateAfterMinutes: 360 },
  { requestType: "attendance_fix", warningAfterMinutes: 720, escalateAfterMinutes: 1440 },
  { requestType: "leave", warningAfterMinutes: 1440, escalateAfterMinutes: 2880 },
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
  { code: "FIN", name: "Finance & Accounting" },
];

export interface AccountSeed {
  nik: string;
  fullName: string;
  email: string | null;
  departmentCode: string;
  role: UserRole;
  contractType: EmploymentContractType;
  joinDate: string;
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
    contractType: "pkwtt",
    joinDate: "2023-01-10",
    jobTitle: "IT System Administrator",
    managerNik: null,
  },
  {
    nik: "HRG001",
    fullName: "Staf HR & GA",
    email: "hr@serak.local",
    departmentCode: "HRGA",
    role: "hr_ga",
    contractType: "pkwtt",
    joinDate: "2023-03-01",
    jobTitle: "HR & GA Specialist",
    managerNik: null,
  },
  {
    nik: "SPV001",
    fullName: "Supervisor Gudang",
    email: "spv.wh@serak.local",
    departmentCode: "WH",
    role: "lead",
    contractType: "pkwtt",
    joinDate: "2023-05-15",
    jobTitle: "Warehouse Supervisor",
    managerNik: null,
  },
  {
    nik: "KRY001",
    fullName: "Operator Gudang",
    email: null,
    departmentCode: "WH",
    role: "employee",
    contractType: "pkwt",
    joinDate: "2025-06-01",
    jobTitle: "Warehouse Operator",
    managerNik: "SPV001",
  },
];

/**
 * 16 karyawan dummy tambahan lintas departemen & jenis kontrak
 * untuk simulasi Cuti (<12 bln vs >=12 bln), Lembur, THR (0 / prorata / penuh), & Approval.
 */
export const SEED_SAMPLE_EMPLOYEES: readonly AccountSeed[] = [
  // Lead tambahan per departemen (PKWTT > 2 tahun)
  {
    nik: "SPV002",
    fullName: "Budi Santoso",
    email: "budi.ops@serak.local",
    departmentCode: "OPS",
    role: "lead",
    contractType: "pkwtt",
    joinDate: "2023-08-01",
    jobTitle: "Operations Supervisor",
    managerNik: null,
  },
  {
    nik: "SPV003",
    fullName: "Rina Kartika",
    email: "rina.fin@serak.local",
    departmentCode: "FIN",
    role: "lead",
    contractType: "pkwtt",
    joinDate: "2024-01-15",
    jobTitle: "Finance Lead",
    managerNik: null,
  },
  // PKWTT (>= 12 bulan -> Cuti 12 hari, THR 100%)
  {
    nik: "KRY002",
    fullName: "Dimas Pratama",
    email: "dimas.it@serak.local",
    departmentCode: "IT",
    role: "employee",
    contractType: "pkwtt",
    joinDate: "2024-03-01",
    jobTitle: "IT Support Engineer",
    managerNik: "ADM001",
  },
  {
    nik: "KRY003",
    fullName: "Siti Nurhaliza",
    email: "siti.hr@serak.local",
    departmentCode: "HRGA",
    role: "employee",
    contractType: "pkwtt",
    joinDate: "2024-06-10",
    jobTitle: "HR Administration",
    managerNik: "HRG001",
  },
  {
    nik: "KRY004",
    fullName: "Hendra Wijaya",
    email: "hendra.fin@serak.local",
    departmentCode: "FIN",
    role: "employee",
    contractType: "pkwtt",
    joinDate: "2024-09-01",
    jobTitle: "Accounting Staff",
    managerNik: "SPV003",
  },
  {
    nik: "KRY005",
    fullName: "Agus Setiawan",
    email: null,
    departmentCode: "OPS",
    role: "employee",
    contractType: "pkwtt",
    joinDate: "2025-02-01",
    jobTitle: "Senior Technician",
    managerNik: "SPV002",
  },
  // PKWT >= 12 bulan (Cuti 12 hari, THR 100%)
  {
    nik: "KRY006",
    fullName: "Nadia Putri",
    email: "nadia.ops@serak.local",
    departmentCode: "OPS",
    role: "employee",
    contractType: "pkwt",
    joinDate: "2025-08-01",
    jobTitle: "Operations Admin",
    managerNik: "SPV002",
  },
  {
    nik: "KRY007",
    fullName: "Fajar Ramadhan",
    email: null,
    departmentCode: "WH",
    role: "employee",
    contractType: "pkwt",
    joinDate: "2025-10-15",
    jobTitle: "Inventory Clerk",
    managerNik: "SPV001",
  },
  // PKWT 1-11 bulan (Belum berhak Cuti, THR prorata)
  {
    nik: "KRY008",
    fullName: "Ayu Lestari",
    email: "ayu.fin@serak.local",
    departmentCode: "FIN",
    role: "employee",
    contractType: "pkwt",
    joinDate: "2026-04-01",
    jobTitle: "AP/AR Staff",
    managerNik: "SPV003",
  },
  {
    nik: "KRY009",
    fullName: "Reza Mahendra",
    email: "reza.it@serak.local",
    departmentCode: "IT",
    role: "employee",
    contractType: "pkwt",
    joinDate: "2026-07-15",
    jobTitle: "Junior Network Technician",
    managerNik: "ADM001",
  },
  // PKWT < 1 bulan (Belum berhak Cuti, THR 0)
  {
    nik: "KRY010",
    fullName: "Tania Wulandari",
    email: "tania.hr@serak.local",
    departmentCode: "HRGA",
    role: "employee",
    contractType: "pkwt",
    joinDate: "2026-12-10",
    jobTitle: "GA Coordinator",
    managerNik: "HRG001",
  },
  // Harian Lepas >= 12 bulan (Cuti 0, THR 100%, lembur HL)
  {
    nik: "HL001",
    fullName: "Joko Susilo",
    email: null,
    departmentCode: "WH",
    role: "employee",
    contractType: "harian_lepas",
    joinDate: "2025-07-01",
    jobTitle: "Helper Gudang",
    managerNik: "SPV001",
  },
  {
    nik: "HL002",
    fullName: "Slamet Riyadi",
    email: null,
    departmentCode: "OPS",
    role: "employee",
    contractType: "harian_lepas",
    joinDate: "2025-11-01",
    jobTitle: "Crew Lapangan",
    managerNik: "SPV002",
  },
  // Harian Lepas 1-11 bulan (Cuti 0, THR prorata, lembur HL)
  {
    nik: "HL003",
    fullName: "Dedi Kurniawan",
    email: null,
    departmentCode: "WH",
    role: "employee",
    contractType: "harian_lepas",
    joinDate: "2026-05-10",
    jobTitle: "Helper Bongkar Muat",
    managerNik: "SPV001",
  },
  {
    nik: "HL004",
    fullName: "Wawan Hermawan",
    email: null,
    departmentCode: "OPS",
    role: "employee",
    contractType: "harian_lepas",
    joinDate: "2026-09-01",
    jobTitle: "Driver Operasional",
    managerNik: "SPV002",
  },
  // Harian Lepas < 1 bulan (Cuti 0, THR 0, lembur HL)
  {
    nik: "HL005",
    fullName: "Eko Prasetyo",
    email: null,
    departmentCode: "WH",
    role: "employee",
    contractType: "harian_lepas",
    joinDate: "2026-12-15",
    jobTitle: "Helper Packing",
    managerNik: "SPV001",
  },
];