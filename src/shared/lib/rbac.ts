import { eq } from "drizzle-orm";
import {
  cookies as nextCookies,
  headers as nextHeaders,
} from "next/headers";
import { getDb, type DbOrTx } from "@/db";
import { employees, session as sessionTable } from "@/db/schema";
import {
  HR_ADMIN_ROLES,
  NEUTRAL_INACTIVE_MESSAGE,
  SENSITIVE_EMPLOYEE_FIELDS,
  type EmploymentStatus,
  type UserRole,
} from "@/shared/constants/roles";
import { getAuth } from "@/shared/lib/auth";
import {
  DEMO_ROLE_COOKIE,
  getDemoSession,
  isDemoMode,
  parseDemoRole,
  parseDemoRoleFromCookieHeader,
} from "@/shared/lib/demo";
import { AuthError, ForbiddenError } from "@/shared/lib/errors";

export interface EmployeeAuthRecord {
  id: string;
  authUserId: string;
  nik: string;
  fullName: string;
  email: string | null;
  departmentId: string;
  managerId: string | null;
  role: UserRole;
  isSystemOwner?: boolean;
  status: EmploymentStatus;
  mustChangePassword: boolean;
}

export interface ActiveEmployeeSession extends Omit<EmployeeAuthRecord, "status"> {
  status: "active";
}

export interface RbacDeps {
  getAuthUserId: (requestHeaders: Headers) => Promise<string | null>;
  findEmployeeByAuthUserId: (
    authUserId: string,
  ) => Promise<EmployeeAuthRecord | null>;
  revokeSessions: (authUserId: string) => Promise<number>;
}

export interface RequireActiveEmployeeOptions {
  roles?: readonly UserRole[];
  allowMustChangePassword?: boolean;
  headers?: Headers;
  deps?: RbacDeps;
}

export async function revokeEmployeeSessions(
  authUserId: string,
  executor?: DbOrTx,
): Promise<number> {
  if (isDemoMode() && !executor) {
    return 0;
  }
  const dbOrTx = executor ?? getDb();
  const deleted = await dbOrTx
    .delete(sessionTable)
    .where(eq(sessionTable.userId, authUserId))
    .returning({ id: sessionTable.id });
  return deleted.length;
}

async function resolveDemoRoleFromRequest(
  explicitHeaders?: Headers,
): Promise<UserRole | null> {
  if (explicitHeaders) {
    return parseDemoRoleFromCookieHeader(explicitHeaders.get("cookie"));
  }

  try {
    const cookieStore = await nextCookies();
    const fromStore = parseDemoRole(
      cookieStore.get(DEMO_ROLE_COOKIE)?.value ?? null,
    );
    if (fromStore) {
      return fromStore;
    }
  } catch {
    // Fallback ke pembacaan header cookie bila dipanggil di luar konteks cookie store
  }

  try {
    const reqHeaders = await nextHeaders();
    return parseDemoRoleFromCookieHeader(reqHeaders.get("cookie"));
  } catch {
    return null;
  }
}

function createDefaultRbacDeps(): RbacDeps {
  return {
    getAuthUserId: async (requestHeaders: Headers) => {
      const result = await getAuth().api.getSession({
        headers: requestHeaders,
      });
      return result?.user?.id ?? null;
    },
    findEmployeeByAuthUserId: async (authUserId: string) => {
      const [row] = await getDb()
        .select({
          id: employees.id,
          authUserId: employees.authUserId,
          nik: employees.nik,
          fullName: employees.fullName,
          email: employees.email,
          departmentId: employees.departmentId,
          managerId: employees.managerId,
          role: employees.role,
          isSystemOwner: employees.isSystemOwner,
          status: employees.status,
          mustChangePassword: employees.mustChangePassword,
        })
        .from(employees)
        .where(eq(employees.authUserId, authUserId))
        .limit(1);

      return row ?? null;
    },
    revokeSessions: (authUserId: string) => revokeEmployeeSessions(authUserId),
  };
}

export async function requireActiveEmployee(
  options: RequireActiveEmployeeOptions = {},
): Promise<ActiveEmployeeSession> {
  if (isDemoMode() && !options.deps) {
    const demoRole = await resolveDemoRoleFromRequest(options.headers);
    if (!demoRole) {
      throw new AuthError(
        "UNAUTHENTICATED",
        401,
        "Sesi demo tidak ditemukan, silakan pilih akun pada panel Masuk 1-Klik",
      );
    }

    const demoEmployee = getDemoSession(demoRole);
    if (options.roles && !options.roles.includes(demoEmployee.role)) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda tidak memiliki izin untuk mengakses resource ini",
      );
    }

    return demoEmployee;
  }

  const requestHeaders = options.headers ?? (await nextHeaders());
  const deps = options.deps ?? createDefaultRbacDeps();

  const authUserId = await deps.getAuthUserId(requestHeaders);
  if (!authUserId) {
    throw new AuthError(
      "UNAUTHENTICATED",
      401,
      "Sesi tidak ditemukan, silakan login",
    );
  }

  const employee = await deps.findEmployeeByAuthUserId(authUserId);
  if (!employee || employee.status !== "active") {
    await deps.revokeSessions(authUserId);
    throw new AuthError("ACCOUNT_INACTIVE", 403, NEUTRAL_INACTIVE_MESSAGE);
  }

  if (employee.mustChangePassword && !options.allowMustChangePassword) {
    throw new ForbiddenError(
      "PASSWORD_CHANGE_REQUIRED",
      "Anda wajib mengganti password awal sebelum melanjutkan",
    );
  }

  if (options.roles && !options.roles.includes(employee.role)) {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Anda tidak memiliki izin untuk mengakses resource ini",
    );
  }

  return {
    id: employee.id,
    authUserId: employee.authUserId,
    nik: employee.nik,
    fullName: employee.fullName,
    email: employee.email,
    departmentId: employee.departmentId,
    managerId: employee.managerId,
    role: employee.role,
    isSystemOwner: employee.isSystemOwner === true,
    status: "active",
    mustChangePassword: employee.mustChangePassword,
  };
}

export function assertStrictSystemOwner(actor: ActiveEmployeeSession): void {
  if (actor.role !== "admin" || actor.isSystemOwner !== true) {
    throw new ForbiddenError(
      "SYSTEM_OWNER_REQUIRED",
      "Hanya Owner Sistem yang dapat mengubah status modul global.",
    );
  }
}

export function assertOwnerOrRoles(
  actor: ActiveEmployeeSession,
  resourceOwnerEmployeeId: string,
  elevatedRoles: readonly UserRole[] = HR_ADMIN_ROLES,
): void {
  if (
    actor.id === resourceOwnerEmployeeId ||
    elevatedRoles.includes(actor.role)
  ) {
    return;
  }
  throw new ForbiddenError(
    "FORBIDDEN",
    "Anda tidak memiliki akses ke data karyawan lain",
  );
}

export function canReadSensitiveHrFields(role: UserRole): boolean {
  return HR_ADMIN_ROLES.includes(role);
}

export function stripSensitiveEmployeeFields<T extends Record<string, unknown>>(
  record: T,
  viewerRole: UserRole,
): T {
  if (canReadSensitiveHrFields(viewerRole)) {
    return record;
  }

  const sanitized: Record<string, unknown> = { ...record };
  for (const field of SENSITIVE_EMPLOYEE_FIELDS) {
    delete sanitized[field];
  }
  return sanitized as T;
}
