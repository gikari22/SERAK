import { z } from "zod";

const isoDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD");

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

const optionalLocation = z
  .string()
  .trim()
  .max(200, "Lokasi fisik maksimal 200 karakter")
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

const baseAssetFields = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Kode aset minimal 2 karakter")
    .max(64, "Kode aset maksimal 64 karakter")
    .transform((val) => val.toUpperCase()),
  name: z
    .string()
    .trim()
    .min(2, "Nama aset minimal 2 karakter")
    .max(150, "Nama aset maksimal 150 karakter"),
  categoryId: z.string().uuid("Kategori tidak valid").nullable().optional(),
  allocationMode: z.enum(["peminjaman", "inventaris"]).default("peminjaman"),
  assignedEmployeeId: optionalUuid,
  ownerDepartmentId: optionalUuid,
  maintenanceDepartmentId: optionalUuid,
  location: optionalLocation,
  conditionNote: z
    .string()
    .trim()
    .max(500, "Catatan kondisi maksimal 500 karakter")
    .nullable()
    .optional(),
});

// 1. Tambah master aset (Admin / HR)
export const createAssetSchema = baseAssetFields.refine(
  (data) =>
    data.allocationMode !== "inventaris" ||
    !(data.assignedEmployeeId && data.ownerDepartmentId),
  {
    message: "Pilih salah satu PIC: Karyawan atau Divisi, tidak keduanya",
    path: ["assignedEmployeeId"],
  },
);

// 2. Edit master aset (status "dipinjam" sengaja tidak boleh diubah manual)
export const updateAssetSchema = baseAssetFields
  .extend({
    id: z.string().uuid("ID aset tidak valid"),
    status: z.enum(["tersedia", "rusak"]).optional(),
  })
  .refine(
    (data) =>
      data.allocationMode !== "inventaris" ||
      !(data.assignedEmployeeId && data.ownerDepartmentId),
    {
      message: "Pilih salah satu PIC: Karyawan atau Divisi, tidak keduanya",
      path: ["assignedEmployeeId"],
    },
  );

// 2b. Serah terima / ubah PIC / ubah lokasi / tarik aset inventaris ke gudang
export const assignInventoryAssetSchema = z
  .object({
    assetId: z.string().uuid("ID aset tidak valid"),
    picType: z.enum(["employee", "department", "unassigned"]),
    assignedEmployeeId: optionalUuid,
    ownerDepartmentId: optionalUuid,
    location: optionalLocation,
    note: z
      .string()
      .trim()
      .max(500, "Catatan serah terima maksimal 500 karakter")
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
  })
  .superRefine((data, ctx) => {
    if (data.picType === "employee" && !data.assignedEmployeeId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Pilih karyawan PIC terlebih dahulu",
        path: ["assignedEmployeeId"],
      });
    }
    if (data.picType === "department" && !data.ownerDepartmentId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Pilih divisi PIC terlebih dahulu",
        path: ["ownerDepartmentId"],
      });
    }
  });

// 3. Pinjam aset (mencerminkan constraint chk_loan_dates di DB)
export const borrowAssetSchema = z
  .object({
    assetId: z.string().uuid("Aset tidak valid"),
    dateBorrow: isoDateString,
    dateDue: isoDateString,
    notes: z
      .string()
      .trim()
      .max(500, "Catatan maksimal 500 karakter")
      .nullable()
      .optional(),
  })
  .refine((data) => data.dateDue >= data.dateBorrow, {
    message: "Tanggal jatuh tempo tidak boleh sebelum tanggal pinjam",
    path: ["dateDue"],
  });

// 4. Kembalikan aset (+ aturan wajib isi catatan kalau ditandai rusak)
export const returnAssetSchema = z
  .object({
    loanId: z.string().uuid("ID peminjaman tidak valid"),
    dateReturn: isoDateString,
    markAsDamaged: z.boolean().default(false),
    conditionNote: z
      .string()
      .trim()
      .max(500, "Catatan kondisi maksimal 500 karakter")
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      !data.markAsDamaged ||
      (data.conditionNote !== null &&
        data.conditionNote !== undefined &&
        data.conditionNote.length >= 5),
    {
      message: "Wajib isi catatan kerusakan minimal 5 karakter",
      path: ["conditionNote"],
    },
  );

export const approveLoanSchema = z.object({
  loanId: z.string().uuid("ID peminjaman tidak valid"),
});

export const cancelOrRejectLoanSchema = z.object({
  loanId: z.string().uuid("ID peminjaman tidak valid"),
  reason: z
    .string()
    .trim()
    .max(500, "Alasan maksimal 500 karakter")
    .optional()
    .nullable(),
});

// 5. Laporkan kerusakan / maintenance aset (auto-tiket lintas divisi)
export const reportAssetMaintenanceSchema = z.object({
  assetId: z.string().uuid("ID aset tidak valid"),
  issueDescription: z
    .string()
    .trim()
    .min(5, "Kronologi kerusakan minimal 5 karakter")
    .max(1000, "Kronologi kerusakan maksimal 1000 karakter"),
});

export type CreateAssetInput = z.infer<typeof createAssetSchema>;
export type UpdateAssetInput = z.infer<typeof updateAssetSchema>;
export type AssignInventoryAssetInput = z.infer<
  typeof assignInventoryAssetSchema
>;
export type BorrowAssetInput = z.infer<typeof borrowAssetSchema>;
export type ReturnAssetInput = z.infer<typeof returnAssetSchema>;
export type ReportAssetMaintenanceInput = z.infer<
  typeof reportAssetMaintenanceSchema
>;
