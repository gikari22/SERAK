import { z } from "zod";
import { CHATTER_ENTITY_TYPES } from "@/features/chatter/types";

export const chatterEntityTypeSchema = z.enum(CHATTER_ENTITY_TYPES, {
  errorMap: () => ({ message: "Tipe record chatter tidak valid." }),
});

export const getRecordChatterSchema = z.object({
  entityType: chatterEntityTypeSchema,
  entityId: z.string().uuid("ID record tidak valid."),
});

export const addRecordNoteSchema = z.object({
  entityType: chatterEntityTypeSchema,
  entityId: z.string().uuid("ID record tidak valid."),
  body: z
    .string({ required_error: "Isi catatan wajib diisi." })
    .trim()
    .min(1, "Isi catatan wajib diisi (minimal 1 karakter).")
    .max(2000, "Isi catatan maksimal 2000 karakter."),
  isInternal: z.boolean().optional().default(false),
});

export type GetRecordChatterInput = z.infer<typeof getRecordChatterSchema>;
export type AddRecordNoteInput = z.input<typeof addRecordNoteSchema>;
