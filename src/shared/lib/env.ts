import { z } from "zod";
import { ValidationError } from "@/shared/lib/errors";

const dbEnvSchema = z.object({
  DATABASE_URL: z
    .string()
    .trim()
    .min(1, "DATABASE_URL wajib diisi")
    .refine(
      (value) =>
        value.startsWith("postgres://") || value.startsWith("postgresql://"),
      "DATABASE_URL harus menggunakan skema postgres:// atau postgresql://",
    ),
});

const authEnvSchema = z.object({
  BETTER_AUTH_SECRET: z
    .string()
    .trim()
    .min(32, "BETTER_AUTH_SECRET minimal 32 karakter"),
  BETTER_AUTH_URL: z
    .string()
    .trim()
    .url("BETTER_AUTH_URL harus berupa URL yang valid"),
});

const r2EnvSchema = z.object({
  R2_ACCOUNT_ID: z.string().trim().min(1, "R2_ACCOUNT_ID wajib diisi"),
  R2_ACCESS_KEY_ID: z.string().trim().min(1, "R2_ACCESS_KEY_ID wajib diisi"),
  R2_SECRET_ACCESS_KEY: z
    .string()
    .trim()
    .min(1, "R2_SECRET_ACCESS_KEY wajib diisi"),
  R2_BUCKET_NAME: z.string().trim().min(1, "R2_BUCKET_NAME wajib diisi"),
});

export type DbEnv = z.infer<typeof dbEnvSchema>;
export type AuthEnv = z.infer<typeof authEnvSchema>;
export type R2Env = z.infer<typeof r2EnvSchema>;

function parseEnv<T extends z.ZodTypeAny>(
  schema: T,
  source: Record<string, string | undefined>,
  groupName: string,
): z.infer<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new ValidationError(
      `Konfigurasi environment ${groupName} tidak valid — ${issues}`,
    );
  }
  return result.data;
}

export function getDbEnv(
  source: Record<string, string | undefined> = process.env,
): DbEnv {
  return parseEnv(dbEnvSchema, source, "Database");
}

export function getAuthEnv(
  source: Record<string, string | undefined> = process.env,
): AuthEnv {
  return parseEnv(authEnvSchema, source, "Auth");
}

export function getR2Env(
  source: Record<string, string | undefined> = process.env,
): R2Env {
  return parseEnv(r2EnvSchema, source, "Cloudflare R2");
}
