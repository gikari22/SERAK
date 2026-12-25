export const USER_ROLES = ["employee", "lead", "hr_ga", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const EMPLOYMENT_STATUSES = [
  "active",
  "frozen",
  "resigned",
  "terminated",
] as const;
export type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number];

export const REHIRE_STATUSES = [
  "eligible",
  "review",
  "not_eligible",
] as const;
export type RehireStatus = (typeof REHIRE_STATUSES)[number];

export const HR_ADMIN_ROLES: readonly UserRole[] = ["hr_ga", "admin"];

export const NEUTRAL_INACTIVE_MESSAGE = "Akun tidak aktif, hubungi HR";
export const NEUTRAL_INVALID_LOGIN_MESSAGE = "NIK/email atau password salah";

export const SENSITIVE_EMPLOYEE_FIELDS = [
  "hrNotes",
  "exitReason",
  "rehireEligible",
] as const;
