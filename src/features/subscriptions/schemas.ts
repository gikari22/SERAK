import { z } from "zod";

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal jatuh tempo harus YYYY-MM-DD");

const optionalUuid = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine(
    (v) => v === null || z.string().uuid().safeParse(v).success,
    "ID referensi tidak valid",
  );

const optionalEmail = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v.toLowerCase() : null))
  .refine(
    (v) => v === null || z.string().email().safeParse(v).success,
    "Format email akun SaaS tidak valid",
  );

const optionalNotes = z
  .string()
  .trim()
  .max(1000, "Catatan maksimal 1000 karakter")
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

const baseSubscriptionFields = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama aplikasi/langganan minimal 2 karakter")
    .max(150, "Nama aplikasi/langganan maksimal 150 karakter"),
  vendor: z
    .string()
    .trim()
    .min(2, "Nama vendor minimal 2 karakter")
    .max(120, "Nama vendor maksimal 120 karakter"),
  category: z
    .string()
    .trim()
    .min(2, "Kategori SaaS minimal 2 karakter")
    .max(80, "Kategori SaaS maksimal 80 karakter"),
  billingCycle: z.enum(["monthly", "quarterly", "yearly"]).default("monthly"),
  costPerCycle: z.coerce
    .number()
    .int("Biaya langganan harus bilangan bulat Rupiah")
    .min(0, "Biaya langganan tidak boleh negatif")
    .max(2_000_000_000, "Biaya langganan melebihi batas"),
  currency: z
    .string()
    .trim()
    .min(3)
    .max(8)
    .default("IDR")
    .transform((v) => v.toUpperCase()),
  totalSeats: z.coerce
    .number()
    .int("Total seat harus bilangan bulat")
    .min(1, "Total seat minimal 1")
    .max(100_000, "Total seat melebihi batas"),
  renewalDate: isoDateSchema,
  ownerDepartmentId: z.string().uuid("Pilih divisi pemilik langganan"),
  picEmployeeId: optionalUuid,
  status: z.enum(["active", "paused", "cancelled"]).default("active"),
  notes: optionalNotes,
});

export const createSubscriptionSchema = baseSubscriptionFields;

export const updateSubscriptionSchema = baseSubscriptionFields.extend({
  id: z.string().uuid("ID langganan tidak valid"),
});

export const assignSubscriptionSeatSchema = z.object({
  subscriptionId: z.string().uuid("ID langganan tidak valid"),
  employeeId: z.string().uuid("Pilih karyawan penerima seat"),
  accountEmail: optionalEmail,
  notes: optionalNotes,
});

export const revokeSubscriptionSeatSchema = z.object({
  seatId: z.string().uuid("ID seat tidak valid"),
  notes: optionalNotes,
});

export const revokeEmployeeSubscriptionSeatsSchema = z.object({
  employeeId: z.string().uuid("ID karyawan tidak valid"),
  notes: optionalNotes,
});

export type CreateSubscriptionInput = z.infer<typeof createSubscriptionSchema>;
export type UpdateSubscriptionInput = z.infer<typeof updateSubscriptionSchema>;
export type AssignSubscriptionSeatInput = z.infer<
  typeof assignSubscriptionSeatSchema
>;
export type RevokeSubscriptionSeatInput = z.infer<
  typeof revokeSubscriptionSeatSchema
>;
