import { z } from "zod";

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD");

const hhmmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format jam harus HH:MM (contoh 08:30)");

export const leavePayloadSchema = z.object({
  kind: z.literal("leave"),
  leaveSubtype: z.enum([
    "tahunan",
    "sakit",
    "menikah",
    "melahirkan",
    "duka",
  ]),
  startDate: isoDateSchema,
  endDate: isoDateSchema,
  durationDays: z.coerce
    .number()
    .positive("Durasi cuti minimal 0,5 hari")
    .max(90, "Durasi cuti maksimal 90 hari per pengajuan"),
  reason: z
    .string()
    .trim()
    .min(5, "Alasan cuti minimal 5 karakter")
    .max(500, "Alasan maksimal 500 karakter"),
});

export const permitPayloadSchema = z.object({
  kind: z.literal("permit"),
  permitCategory: z.enum([
    "datang_terlambat",
    "pulang_cepat",
    "urusan_pribadi",
    "sakit_singkat",
    "keperluan_mendadak",
  ]),
  date: isoDateSchema,
  startTime: hhmmSchema,
  endTime: hhmmSchema,
  reason: z
    .string()
    .trim()
    .min(5, "Alasan izin minimal 5 karakter")
    .max(500, "Alasan maksimal 500 karakter"),
});

export const overtimePayloadSchema = z.object({
  kind: z.literal("overtime"),
  mode: z.enum(["rencana", "aktual"]),
  date: isoDateSchema,
  startTime: hhmmSchema,
  endTime: hhmmSchema,
  durationHours: z.coerce
    .number()
    .min(0.5, "Durasi lembur minimal 0,5 jam")
    .max(12, "Durasi lembur maksimal 12 jam per hari"),
  workDescription: z
    .string()
    .trim()
    .min(5, "Uraian pekerjaan lembur minimal 5 karakter")
    .max(500, "Uraian pekerjaan maksimal 500 karakter"),
});

export const attendanceFixPayloadSchema = z.object({
  kind: z.literal("attendance_fix"),
  issueCategory: z.enum([
    "lupa_tap_masuk",
    "lupa_tap_pulang",
    "kendala_mesin_absen",
    "dinas_luar",
  ]),
  date: isoDateSchema,
  expectedClockIn: hhmmSchema,
  expectedClockOut: hhmmSchema,
  reason: z
    .string()
    .trim()
    .min(5, "Alasan koreksi absen minimal 5 karakter")
    .max(500, "Alasan maksimal 500 karakter"),
});

export const createHrRequestSchema = z
  .object({
    payload: z.discriminatedUnion("kind", [
      leavePayloadSchema,
      permitPayloadSchema,
      overtimePayloadSchema,
      attendanceFixPayloadSchema,
    ]),
    saveAsDraft: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (
      data.payload.kind === "leave" &&
      data.payload.endDate < data.payload.startDate
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Tanggal selesai tidak boleh sebelum tanggal mulai",
        path: ["payload", "endDate"],
      });
    }
  });

export const submitDraftHrRequestSchema = z.object({
  requestId: z.string().uuid("ID pengajuan tidak valid"),
});

export const cancelHrRequestSchema = z.object({
  requestId: z.string().uuid("ID pengajuan tidak valid"),
  reason: z
    .string()
    .trim()
    .max(300, "Alasan pembatalan maksimal 300 karakter")
    .optional(),
});

export type CreateHrRequestInput = z.infer<typeof createHrRequestSchema>;
export type SubmitDraftHrRequestInput = z.infer<
  typeof submitDraftHrRequestSchema
>;
export type CancelHrRequestInput = z.infer<typeof cancelHrRequestSchema>;