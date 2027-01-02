import { z } from "zod";
import { EMPLOYMENT_CONTRACT_TYPES } from "@/shared/constants/defaults";
import {
  EMPLOYMENT_STATUSES,
  REHIRE_STATUSES,
  USER_ROLES,
} from "@/shared/constants/roles";

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD")
  .refine((value) => {
    const [y, m, d] = value.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }, "Tanggal tidak valid");

const passwordSchema = z
  .string()
  .min(8, "Password minimal 8 karakter")
  .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), {
    message: "Password harus kombinasi huruf dan angka",
  });

export const createEmployeeSchema = z.object({
  nik: z
    .string()
    .trim()
    .min(2, "NIK minimal 2 karakter")
    .max(32, "NIK maksimal 32 karakter")
    .regex(/^[a-zA-Z0-9._/-]+$/, "NIK hanya boleh huruf, angka, titik, _, /, atau -")
    .transform((v) => v.toUpperCase()),
  erpEmployeeId: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((v) => (v ? v : null)),
  fullName: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter")
    .max(150, "Nama lengkap maksimal 150 karakter"),
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toLowerCase() : null))
    .refine(
      (v) => v === null || z.string().email().safeParse(v).success,
      "Format email tidak valid",
    ),
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((v) => (v ? v : null)),
  departmentId: z.string().uuid("Pilih departemen yang valid"),
  managerId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine(
      (v) => v === null || z.string().uuid().safeParse(v).success,
      "Atasan tidak valid",
    ),
  role: z.enum(USER_ROLES),
  contractType: z.enum(EMPLOYMENT_CONTRACT_TYPES).default("pkwt"),
  jobTitle: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v ? v : null)),
  currentJoinDate: isoDateSchema,
  initialPassword: passwordSchema,
});

export const updateEmployeeSchema = z.object({
  erpEmployeeId: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((v) => (v ? v : null)),
  fullName: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter")
    .max(150),
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toLowerCase() : null))
    .refine(
      (v) => v === null || z.string().email().safeParse(v).success,
      "Format email tidak valid",
    ),
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((v) => (v ? v : null)),
  departmentId: z.string().uuid("Pilih departemen yang valid"),
  managerId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine(
      (v) => v === null || z.string().uuid().safeParse(v).success,
      "Atasan tidak valid",
    ),
  role: z.enum(USER_ROLES),
  contractType: z.enum(EMPLOYMENT_CONTRACT_TYPES).optional(),
  hrNotes: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((v) => (v ? v : null)),
});

export const resetPasswordSchema = z.object({
  newTemporaryPassword: passwordSchema,
});

export const offboardingSchema = z.object({
  targetStatus: z.enum(["frozen", "resigned", "terminated"]),
  exitDate: isoDateSchema.optional().nullable(),
  exitReason: z
    .string()
    .trim()
    .min(3, "Alasan perubahan status minimal 3 karakter")
    .max(1000),
  rehireEligible: z.enum(REHIRE_STATUSES).optional().nullable(),
  hrNotes: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((v) => (v ? v : null)),
  autoCancelPendingRequests: z.boolean().default(false),
  pullPermanentInventoryToWarehouse: z.boolean().default(false),
  revokeActiveSubscriptionSeats: z.boolean().default(false),
  reassignToEmployeeId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine(
      (v) => v === null || z.string().uuid().safeParse(v).success,
      "Karyawan pengganti tidak valid",
    ),
});

export const rehireSchema = z.object({
  departmentId: z.string().uuid("Pilih departemen yang valid"),
  jobTitle: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v ? v : null)),
  joinDate: isoDateSchema,
  newTemporaryPassword: passwordSchema.optional(),
  overrideNotEligibleNote: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => (v ? v : "")),
});

export const csvDepartmentRowSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Kode departemen wajib diisi")
    .max(32)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, "Nama departemen wajib diisi").max(120),
  erp_department_id: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((v) => (v ? v : null)),
});

export const csvEmployeeRowSchema = z.object({
  nik: z
    .string()
    .trim()
    .min(2, "NIK minimal 2 karakter")
    .max(32)
    .regex(/^[a-zA-Z0-9._/-]+$/, "Format NIK tidak valid")
    .transform((v) => v.toUpperCase()),
  full_name: z.string().trim().min(2, "Nama lengkap wajib diisi").max(150),
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toLowerCase() : null))
    .refine(
      (v) => v === null || z.string().email().safeParse(v).success,
      "Format email tidak valid",
    ),
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((v) => (v ? v : null)),
  department_code: z
    .string()
    .trim()
    .min(1, "Kode departemen wajib diisi")
    .transform((v) => v.toUpperCase()),
  role: z.enum(USER_ROLES).default("employee"),
  current_join_date: isoDateSchema,
  job_title: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v ? v : null)),
  erp_employee_id: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((v) => (v ? v : null)),
});

export const employeeStatusFilterSchema = z.enum([
  "all",
  ...EMPLOYMENT_STATUSES,
]);
