import { z } from "zod";

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Masukkan NIK atau email kantor Anda")
    .max(150, "NIK atau email terlalu panjang"),
  password: z.string().min(1, "Masukkan password Anda"),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Masukkan password saat ini"),
    newPassword: z
      .string()
      .min(8, "Password baru minimal 8 karakter")
      .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), {
        message: "Password baru harus kombinasi huruf dan angka",
      }),
    confirmPassword: z.string().min(1, "Ulangi password baru Anda"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi password baru tidak sama",
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    path: ["newPassword"],
    message: "Password baru tidak boleh sama dengan password saat ini",
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
