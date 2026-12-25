import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { account, employees, session as sessionTable } from "@/db/schema";
import {
  NEUTRAL_INACTIVE_MESSAGE,
  NEUTRAL_INVALID_LOGIN_MESSAGE,
  type EmploymentStatus,
  type UserRole,
} from "@/shared/constants/roles";
import { logAudit, type AuditLogInput } from "@/shared/lib/audit";
import { hashPassword, verifyPassword } from "@/shared/lib/password";
import {
  checkRateLimit,
  clearRateLimit,
  recordFailedAttempt,
} from "@/shared/lib/rate-limit";
import { revokeEmployeeSessions, type ActiveEmployeeSession } from "@/shared/lib/rbac";
import { changePasswordSchema, loginSchema } from "@/features/auth/schemas";
import {
  findAuthAccountByIdentifier,
  getCredentialPasswordHash,
} from "@/features/auth/queries";

export interface AuthAccountCandidate {
  employeeId: string;
  authUserId: string;
  nik: string;
  fullName: string;
  email: string | null;
  authUserEmail: string;
  passwordHash: string;
  role: UserRole;
  status: EmploymentStatus;
  mustChangePassword: boolean;
}

export interface AuthServiceDeps {
  findAccountByIdentifier: (
    identifier: string,
  ) => Promise<AuthAccountCandidate | null>;
  createSession: (authUserEmail: string, password: string) => Promise<void>;
  revokeSessions: (authUserId: string) => Promise<number>;
  writeAudit: (entry: AuditLogInput) => Promise<void>;
}

export interface LoginServiceInput {
  identifier: string;
  password: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export type LoginServiceResult =
  | { ok: true; redirectTo: "/dashboard" | "/change-password" }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export interface ChangePasswordDeps {
  getCurrentPasswordHash: (authUserId: string) => Promise<string | null>;
  updatePasswordAndClearFlag: (params: {
    employeeId: string;
    authUserId: string;
    newPasswordHash: string;
    currentSessionId: string | null;
  }) => Promise<void>;
  writeAudit: (entry: AuditLogInput) => Promise<void>;
}

export interface ChangePasswordServiceInput {
  actor: ActiveEmployeeSession;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  currentSessionId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export type ChangePasswordServiceResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

// Pre-computed dummy hash for timing-attack mitigation when identifier is missing
let dummyHashPromise: Promise<string> | null = null;
function getDummyPasswordHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword("DummyTimingMitigation2026!");
  }
  return dummyHashPromise;
}

function buildRateLimitKey(ipAddress: string | null, identifier: string): string {
  return `login:${ipAddress ?? "unknown"}:${identifier.trim().toLowerCase()}`;
}

export async function loginWithNikOrEmail(
  input: LoginServiceInput,
  deps?: AuthServiceDeps,
): Promise<LoginServiceResult> {
  const parsed = loginSchema.safeParse({
    identifier: input.identifier,
    password: input.password,
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "identifier");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      error: "Mohon lengkapi NIK/email dan password Anda",
      fieldErrors,
    };
  }

  const normalizedId = parsed.data.identifier.toLowerCase();
  const rateKey = buildRateLimitKey(input.ipAddress, normalizedId);
  const rateState = checkRateLimit(rateKey);

  if (!rateState.allowed) {
    return {
      ok: false,
      error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${Math.ceil(rateState.retryAfterSeconds / 60)} menit.`,
    };
  }

  const resolvedDeps: AuthServiceDeps = deps ?? {
    findAccountByIdentifier: findAuthAccountByIdentifier,
    createSession: async () => {
      throw new Error("createSession dependency wajib diisi pada runtime auth");
    },
    revokeSessions: (authUserId) => revokeEmployeeSessions(authUserId),
    writeAudit: (entry) => logAudit(entry),
  };

  const candidate = await resolvedDeps.findAccountByIdentifier(normalizedId);
  if (!candidate) {
    await verifyPassword(await getDummyPasswordHash(), parsed.data.password);
    recordFailedAttempt(rateKey);
    await resolvedDeps.writeAudit({
      action: "AUTH_LOGIN_FAIL",
      entityType: "auth",
      afterData: { identifier: normalizedId, reason: "not_found" },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return { ok: false, error: NEUTRAL_INVALID_LOGIN_MESSAGE };
  }

  const passwordValid = await verifyPassword(
    candidate.passwordHash,
    parsed.data.password,
  );
  if (!passwordValid) {
    recordFailedAttempt(rateKey);
    await resolvedDeps.writeAudit({
      actorEmployeeId: candidate.employeeId,
      actorRole: candidate.role,
      action: "AUTH_LOGIN_FAIL",
      entityType: "employees",
      entityId: candidate.employeeId,
      afterData: { nik: candidate.nik, reason: "wrong_password" },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return { ok: false, error: NEUTRAL_INVALID_LOGIN_MESSAGE };
  }

  if (candidate.status !== "active") {
    await resolvedDeps.revokeSessions(candidate.authUserId);
    await resolvedDeps.writeAudit({
      actorEmployeeId: candidate.employeeId,
      actorRole: candidate.role,
      action: "AUTH_LOGIN_BLOCKED_INACTIVE",
      entityType: "employees",
      entityId: candidate.employeeId,
      afterData: { nik: candidate.nik, status: candidate.status },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return { ok: false, error: NEUTRAL_INACTIVE_MESSAGE };
  }

  await resolvedDeps.createSession(candidate.authUserEmail, parsed.data.password);
  clearRateLimit(rateKey);

  await resolvedDeps.writeAudit({
    actorEmployeeId: candidate.employeeId,
    actorRole: candidate.role,
    action: "AUTH_LOGIN_SUCCESS",
    entityType: "employees",
    entityId: candidate.employeeId,
    afterData: {
      nik: candidate.nik,
      mustChangePassword: candidate.mustChangePassword,
    },
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  return {
    ok: true,
    redirectTo: candidate.mustChangePassword
      ? "/change-password"
      : "/dashboard",
  };
}

function createDefaultChangePasswordDeps(): ChangePasswordDeps {
  return {
    getCurrentPasswordHash: getCredentialPasswordHash,
    updatePasswordAndClearFlag: async ({
      employeeId,
      authUserId,
      newPasswordHash,
      currentSessionId,
    }) => {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx
          .update(account)
          .set({ password: newPasswordHash, updatedAt: new Date() })
          .where(
            and(
              eq(account.userId, authUserId),
              eq(account.providerId, "credential"),
            ),
          );

        await tx
          .update(employees)
          .set({ mustChangePassword: false, updatedAt: new Date() })
          .where(eq(employees.id, employeeId));

        if (currentSessionId) {
          await tx
            .delete(sessionTable)
            .where(
              and(
                eq(sessionTable.userId, authUserId),
                ne(sessionTable.id, currentSessionId),
              ),
            );
        }
      });
    },
    writeAudit: (entry) => logAudit(entry),
  };
}

export async function changeEmployeePassword(
  input: ChangePasswordServiceInput,
  deps?: ChangePasswordDeps,
): Promise<ChangePasswordServiceResult> {
  const parsed = changePasswordSchema.safeParse({
    currentPassword: input.currentPassword,
    newPassword: input.newPassword,
    confirmPassword: input.confirmPassword,
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "newPassword");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      error: "Mohon periksa kembali isian password Anda",
      fieldErrors,
    };
  }

  const resolvedDeps = deps ?? createDefaultChangePasswordDeps();
  const currentHash = await resolvedDeps.getCurrentPasswordHash(
    input.actor.authUserId,
  );
  if (!currentHash) {
    return {
      ok: false,
      error: "Kredensial akun tidak ditemukan, hubungi Admin",
    };
  }

  const isCurrentValid = await verifyPassword(
    currentHash,
    parsed.data.currentPassword,
  );
  if (!isCurrentValid) {
    return {
      ok: false,
      error: "Password saat ini tidak sesuai",
      fieldErrors: { currentPassword: "Password saat ini tidak sesuai" },
    };
  }

  const newPasswordHash = await hashPassword(parsed.data.newPassword);
  await resolvedDeps.updatePasswordAndClearFlag({
    employeeId: input.actor.id,
    authUserId: input.actor.authUserId,
    newPasswordHash,
    currentSessionId: input.currentSessionId,
  });

  await resolvedDeps.writeAudit({
    actorEmployeeId: input.actor.id,
    actorRole: input.actor.role,
    action: "AUTH_PASSWORD_CHANGED",
    entityType: "employees",
    entityId: input.actor.id,
    afterData: {
      nik: input.actor.nik,
      mustChangePassword: false,
      otherSessionsRevoked: Boolean(input.currentSessionId),
    },
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  return { ok: true };
}
