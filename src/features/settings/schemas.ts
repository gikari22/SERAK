import { z } from "zod";

export const assetLoanPolicySchema = z.object({
  maxLoanDays: z.coerce
    .number()
    .int("Batas hari pinjam harus bilangan bulat")
    .min(1, "Batas hari pinjam minimal 1 hari")
    .max(90, "Batas hari pinjam maksimal 90 hari"),
  fineEnabled: z.boolean(),
  defaultDailyFine: z.coerce
    .number()
    .min(0, "Tarif denda tidak boleh negatif")
    .max(10_000_000, "Tarif denda terlalu besar"),
  gracePeriodDays: z.coerce
    .number()
    .int("Masa tenggang harus bilangan bulat")
    .min(0, "Masa tenggang tidak boleh negatif")
    .max(30, "Masa tenggang maksimal 30 hari"),
});

function parseOptionalNonNegativeNumber(
  raw: unknown,
  label: string,
  options: { integer?: boolean; min?: number; max?: number },
) {
  if (raw === null || raw === undefined) {
    return null;
  }
  const text = String(raw).trim();
  if (text === "") {
    return null;
  }
  const parsed = Number(text);
  if (!Number.isFinite(parsed)) {
    return Number.NaN;
  }
  if (options.integer && !Number.isInteger(parsed)) {
    return Number.NaN;
  }
  if (options.min !== undefined && parsed < options.min) {
    throw new Error(`${label} minimal ${options.min}`);
  }
  if (options.max !== undefined && parsed > options.max) {
    throw new Error(`${label} maksimal ${options.max}`);
  }
  return parsed;
}

export const assetCategoryOverrideSchema = z.object({
  id: z.string().uuid().optional(),
  name: z
    .string()
    .trim()
    .min(2, "Nama kategori minimal 2 karakter")
    .max(120, "Nama kategori maksimal 120 karakter"),
  dailyFineOverride: z
    .unknown()
    .transform((value, ctx) => {
      try {
        const result = parseOptionalNonNegativeNumber(
          value,
          "Override tarif denda",
          { min: 0, max: 10_000_000 },
        );
        if (result !== null && Number.isNaN(result)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Override tarif denda harus berupa angka valid",
          });
          return z.NEVER;
        }
        return result;
      } catch (err) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: err instanceof Error ? err.message : "Nilai tidak valid",
        });
        return z.NEVER;
      }
    }),
  maxLoanDaysOverride: z
    .unknown()
    .transform((value, ctx) => {
      try {
        const result = parseOptionalNonNegativeNumber(
          value,
          "Override maks. hari pinjam",
          { integer: true, min: 1, max: 90 },
        );
        if (result !== null && Number.isNaN(result)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Override maks. hari pinjam harus bilangan bulat",
          });
          return z.NEVER;
        }
        return result;
      } catch (err) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: err instanceof Error ? err.message : "Nilai tidak valid",
        });
        return z.NEVER;
      }
    }),
  gracePeriodDaysOverride: z
    .unknown()
    .transform((value, ctx) => {
      try {
        const result = parseOptionalNonNegativeNumber(
          value,
          "Override masa tenggang",
          { integer: true, min: 0, max: 30 },
        );
        if (result !== null && Number.isNaN(result)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Override masa tenggang harus bilangan bulat",
          });
          return z.NEVER;
        }
        return result;
      } catch (err) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: err instanceof Error ? err.message : "Nilai tidak valid",
        });
        return z.NEVER;
      }
    }),
  maintenanceDepartmentId: z
    .union([z.string(), z.null()])
    .optional()
    .transform((value, ctx) => {
      if (value === undefined) {
        return undefined;
      }
      if (value === null) {
        return null;
      }
      const trimmed = value.trim();
      if (!trimmed) {
        return null;
      }
      if (!z.string().uuid().safeParse(trimmed).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Divisi maintenance tidak valid",
        });
        return z.NEVER;
      }
      return trimmed;
    }),
});

export const approvalRuleItemSchema = z
  .object({
    requestType: z.enum(["permit", "overtime", "attendance_fix", "leave"]),
    warningAfterMinutes: z.coerce
      .number()
      .int("Durasi peringatan harus berupa menit bulat")
      .min(15, "Durasi peringatan minimal 15 menit")
      .max(43_140, "Durasi peringatan maksimal 719 jam"),
    escalateAfterMinutes: z.coerce
      .number()
      .int("Durasi eskalasi harus berupa menit bulat")
      .min(30, "Durasi eskalasi minimal 30 menit")
      .max(43_200, "Durasi eskalasi maksimal 720 jam (30 hari)"),
    escalationHours: z.coerce
      .number()
      .int("SLA eskalasi harus bilangan bulat jam")
      .min(1, "SLA eskalasi minimal 1 jam")
      .max(720, "SLA eskalasi maksimal 720 jam")
      .optional(),
    isActive: z.boolean(),
  })
  .refine(
    (rule) => rule.escalateAfterMinutes > rule.warningAfterMinutes,
    {
      path: ["escalateAfterMinutes"],
      message: "Batas eskalasi ke HR harus lebih besar dari waktu peringatan",
    },
  );

export const approvalRulesFormSchema = z.object({
  rules: z.array(approvalRuleItemSchema).min(1),
});

export const ticketSlaHoursSchema = z
  .object({
    urgent: z.coerce
      .number()
      .int()
      .min(1, "SLA Darurat minimal 1 jam")
      .max(720),
    high: z.coerce.number().int().min(1, "SLA Tinggi minimal 1 jam").max(720),
    medium: z.coerce
      .number()
      .int()
      .min(1, "SLA Normal minimal 1 jam")
      .max(720),
    low: z.coerce.number().int().min(1, "SLA Rendah minimal 1 jam").max(720),
  })
  .refine((sla) => sla.urgent <= sla.high, {
    path: ["high"],
    message: "SLA Tinggi harus >= SLA Darurat",
  })
  .refine((sla) => sla.high <= sla.medium, {
    path: ["medium"],
    message: "SLA Normal harus >= SLA Tinggi",
  })
  .refine((sla) => sla.medium <= sla.low, {
    path: ["low"],
    message: "SLA Rendah harus >= SLA Normal",
  });

export const hrCompensationPolicySchema = z.object({
  payrollCutoffDay: z.coerce
    .number()
    .int("Tanggal tutup buku harus bilangan bulat")
    .min(1, "Tanggal tutup buku minimal 1")
    .max(31, "Tanggal tutup buku maksimal 31"),
  harianLepasOvertimeRate: z.coerce
    .number()
    .int("Tarif lembur Harian Lepas harus bilangan bulat")
    .min(0, "Tarif lembur Harian Lepas tidak boleh negatif")
    .max(10_000_000, "Tarif lembur terlalu besar"),
  pkwtOvertimeRate: z.coerce
    .number()
    .int("Tarif lembur PKWT harus bilangan bulat")
    .min(0, "Tarif lembur PKWT tidak boleh negatif")
    .max(10_000_000, "Tarif lembur terlalu besar"),
  pkwttOvertimeRate: z.coerce
    .number()
    .int("Tarif lembur PKWTT harus bilangan bulat")
    .min(0, "Tarif lembur PKWTT tidak boleh negatif")
    .max(10_000_000, "Tarif lembur terlalu besar"),
});
