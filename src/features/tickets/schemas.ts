import { z } from "zod";

export const createTicketSchema = z.object({
  targetDepartmentId: z.string().uuid("Departemen tujuan tidak valid"),
  category: z
    .string()
    .trim()
    .min(2, "Kategori tiket wajib diisi")
    .max(80, "Kategori maksimal 80 karakter"),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  title: z
    .string()
    .trim()
    .min(5, "Judul tiket minimal 5 karakter")
    .max(180, "Judul tiket maksimal 180 karakter"),
  description: z
    .string()
    .trim()
    .min(10, "Deskripsi masalah minimal 10 karakter")
    .max(2000, "Deskripsi maksimal 2000 karakter"),
  erpRefNumber: z
    .string()
    .trim()
    .max(80, "Nomor referensi ERP maksimal 80 karakter")
    .nullable()
    .optional(),
});

export const updateTicketSchema = z.object({
  ticketId: z.string().uuid("ID tiket tidak valid"),
  status: z
    .enum(["open", "in_progress", "waiting", "resolved", "closed"])
    .optional(),
  assigneeId: z.string().uuid("ID PIC tidak valid").nullable().optional(),
  erpRefNumber: z
    .string()
    .trim()
    .max(80, "Nomor referensi ERP maksimal 80 karakter")
    .nullable()
    .optional(),
});

export const addTicketCommentSchema = z.object({
  ticketId: z.string().uuid("ID tiket tidak valid"),
  body: z
    .string()
    .trim()
    .min(2, "Komentar minimal 2 karakter")
    .max(2000, "Komentar maksimal 2000 karakter"),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;
export type AddTicketCommentInput = z.infer<typeof addTicketCommentSchema>;