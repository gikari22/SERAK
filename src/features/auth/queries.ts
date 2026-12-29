import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { account, employees, user } from "@/db/schema";
import { isDemoMode } from "@/shared/lib/demo";
import type { AuthAccountCandidate } from "@/features/auth/service";

export async function findAuthAccountByIdentifier(
  rawIdentifier: string,
): Promise<AuthAccountCandidate | null> {
  if (isDemoMode()) {
    return null;
  }
  const identifier = rawIdentifier.trim().toLowerCase();
  if (!identifier) {
    return null;
  }

  const db = getDb();
  const isEmail = identifier.includes("@");

  const [row] = await db
    .select({
      employeeId: employees.id,
      authUserId: employees.authUserId,
      nik: employees.nik,
      fullName: employees.fullName,
      email: employees.email,
      authUserEmail: user.email,
      passwordHash: account.password,
      role: employees.role,
      status: employees.status,
      mustChangePassword: employees.mustChangePassword,
    })
    .from(employees)
    .innerJoin(user, eq(user.id, employees.authUserId))
    .innerJoin(
      account,
      and(
        eq(account.userId, employees.authUserId),
        eq(account.providerId, "credential"),
      ),
    )
    .where(
      isEmail
        ? sql`LOWER(${employees.email}) = ${identifier}`
        : sql`LOWER(${employees.nik}) = ${identifier}`,
    )
    .limit(1);

  if (!row || !row.passwordHash) {
    return null;
  }

  return {
    ...row,
    passwordHash: row.passwordHash,
  };
}

export async function getCredentialPasswordHash(
  authUserId: string,
): Promise<string | null> {
  if (isDemoMode()) {
    return null;
  }
  const [row] = await getDb()
    .select({ password: account.password })
    .from(account)
    .where(
      and(
        eq(account.userId, authUserId),
        eq(account.providerId, "credential"),
      ),
    )
    .limit(1);

  return row?.password ?? null;
}
