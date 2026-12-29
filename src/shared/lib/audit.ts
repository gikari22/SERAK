import { getDb, type DbOrTx } from "@/db";
import { auditLogs } from "@/db/schema";
import { isDemoMode } from "@/shared/lib/demo";
import { ValidationError } from "@/shared/lib/errors";

export interface AuditLogInput {
  actorEmployeeId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

const SENSITIVE_KEY_PATTERNS = [
  "password",
  "token",
  "secret",
  "authorization",
  "cookie",
  "apikey",
  "api_key",
] as const;

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return SENSITIVE_KEY_PATTERNS.some((pattern) => normalized.includes(pattern));
}

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }
  if (value !== null && typeof value === "object" && !(value instanceof Date)) {
    const result: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      result[key] = isSensitiveKey(key) ? "[REDACTED]" : sanitizeValue(nested);
    }
    return result;
  }
  return value;
}

export function sanitizeAuditPayload(
  payload: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!payload) {
    return null;
  }
  return sanitizeValue(payload) as Record<string, unknown>;
}

export async function logAudit(
  input: AuditLogInput,
  executor?: DbOrTx,
): Promise<void> {
  const action = input.action.trim();
  const entityType = input.entityType.trim();

  if (!action) {
    throw new ValidationError("Field action pada log audit wajib diisi");
  }
  if (!entityType) {
    throw new ValidationError("Field entityType pada log audit wajib diisi");
  }

  if (isDemoMode() && !executor) {
    return;
  }

  const dbOrTx = executor ?? getDb();
  await dbOrTx.insert(auditLogs).values({
    actorEmployeeId: input.actorEmployeeId ?? null,
    actorRole: input.actorRole ?? null,
    action,
    entityType,
    entityId: input.entityId ?? null,
    beforeData: sanitizeAuditPayload(input.beforeData),
    afterData: sanitizeAuditPayload(input.afterData),
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
  });
}
