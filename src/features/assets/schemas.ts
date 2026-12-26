import { z } from "zod";

const isoDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD");

// 1. Tambah master aset (Admin / HR)
export const createAssetSchema = z.object({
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
  conditionNote: z
    .string()
    .trim()
    .max(500, "Catatan kondisi maksimal 500 karakter")
    .nullable()
    .optional(),
});

// 2. Edit master aset (status "dipinjam" sengaja tidak boleh diubah manual)
export const updateAssetSchema = createAssetSchema.extend({
  id: z.string().uuid("ID aset tidak valid"),
  status: z.enum(["tersedia", "rusak"]).optional(),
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
  reason: z.string().trim().max(500, "Alasan maksimal 500 karakter").optional().nullable(),
});


export type CreateAssetInput = z.infer<typeof createAssetSchema>;
export type UpdateAssetInput = z.infer<typeof updateAssetSchema>;
export type BorrowAssetInput = z.infer<typeof borrowAssetSchema>;
export type ReturnAssetInput = z.infer<typeof returnAssetSchema>;