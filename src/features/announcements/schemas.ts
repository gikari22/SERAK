import { z } from "zod";
import {
  isValidExternalDocumentUrl,
  normalizeDocumentUrl,
} from "@/features/announcements/helpers";

const optionalDocumentUrlSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => normalizeDocumentUrl(val))
  .refine(
    (val) => isValidExternalDocumentUrl(val),
    "URL dokumen harus menggunakan protokol https:// atau http:// yang valid",
  );

const optionalDepartmentIdSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (val) => val === null || z.string().uuid().safeParse(val).success,
    "Divisi target tidak valid",
  );

const optionalExpiresAtSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined) return null;
    const trimmed = val.trim();
    if (!trimmed) return null;
    // Jika input YYYY-MM-DD, jadikan akhir hari WIB (23:59:59+07:00)
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return `${trimmed}T23:59:59+07:00`;
    }
    return trimmed;
  })
  .refine((val) => {
    if (val === null) return true;
    const parsed = new Date(val);
    return !Number.isNaN(parsed.getTime());
  }, "Tanggal kedaluwarsa tidak valid");

export const createAnnouncementSchema = z.object({
  category: z.enum(["pengumuman", "memo", "sop"], {
    errorMap: () => ({ message: "Kategori harus Pengumuman, Memo, atau SOP" }),
  }),
  title: z
    .string()
    .trim()
    .min(3, "Judul minimal 3 karakter")
    .max(160, "Judul maksimal 160 karakter"),
  content: z
    .string()
    .trim()
    .min(10, "Isi pengumuman/SOP minimal 10 karakter")
    .max(10_000, "Isi pengumuman/SOP maksimal 10.000 karakter"),
  documentUrl: optionalDocumentUrlSchema,
  targetDepartmentId: optionalDepartmentIdSchema,
  isPinned: z.boolean().default(false),
  requiresAcknowledgment: z.boolean().default(false),
  expiresAt: optionalExpiresAtSchema,
});

export const updateAnnouncementSchema = createAnnouncementSchema.extend({
  id: z.string().uuid("ID pengumuman tidak valid"),
});

export const togglePinAnnouncementSchema = z.object({
  id: z.string().uuid("ID pengumuman tidak valid"),
  isPinned: z.boolean(),
});

export const archiveAnnouncementSchema = z.object({
  id: z.string().uuid("ID pengumuman tidak valid"),
  isActive: z.boolean().default(false),
});

export const acknowledgeAnnouncementSchema = z.object({
  announcementId: z.string().uuid("ID pengumuman tidak valid"),
});

export type CreateAnnouncementInput = z.input<typeof createAnnouncementSchema>;
export type UpdateAnnouncementInput = z.input<typeof updateAnnouncementSchema>;
export type TogglePinAnnouncementInput = z.infer<
  typeof togglePinAnnouncementSchema
>;
export type ArchiveAnnouncementInput = z.input<typeof archiveAnnouncementSchema>;
export type AcknowledgeAnnouncementInput = z.infer<
  typeof acknowledgeAnnouncementSchema
>;
