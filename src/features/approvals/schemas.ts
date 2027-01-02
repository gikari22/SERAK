import { z } from "zod";

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD");

export const approveRequestSchema = z.object({
  requestId: z.string().uuid("ID pengajuan tidak valid"),
  note: z.string().trim().max(300, "Catatan maksimal 300 karakter").optional(),
});

export const rejectRequestSchema = z.object({
  requestId: z.string().uuid("ID pengajuan tidak valid"),
  reason: z
    .string()
    .trim()
    .min(5, "Alasan penolakan minimal 5 karakter")
    .max(500, "Alasan penolakan maksimal 500 karakter"),
});

export const createDelegationSchema = z
  .object({
    delegateId: z.string().uuid("Kandidat delegasi tidak valid"),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    reason: z
      .string()
      .trim()
      .max(300, "Alasan delegasi maksimal 300 karakter")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Tanggal selesai delegasi tidak boleh sebelum tanggal mulai",
        path: ["endDate"],
      });
    }
  });

export const revokeDelegationSchema = z.object({
  delegationId: z.string().uuid("ID delegasi tidak valid"),
});

export type ApproveRequestInput = z.infer<typeof approveRequestSchema>;
export type RejectRequestInput = z.infer<typeof rejectRequestSchema>;
export type CreateDelegationInput = z.infer<typeof createDelegationSchema>;
export type RevokeDelegationInput = z.infer<typeof revokeDelegationSchema>;