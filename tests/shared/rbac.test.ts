import { describe, expect, it, vi } from "vitest";
import { NEUTRAL_INACTIVE_MESSAGE } from "@/shared/constants/roles";
import { AuthError, ForbiddenError, ValidationError } from "@/shared/lib/errors";
import {
  hashPassword,
  validatePasswordPolicy,
  verifyPassword,
} from "@/shared/lib/password";
import {
  assertOwnerOrRoles,
  canReadSensitiveHrFields,
  requireActiveEmployee,
  stripSensitiveEmployeeFields,
  type EmployeeAuthRecord,
} from "@/shared/lib/rbac";

const ACTIVE_EMPLOYEE: EmployeeAuthRecord = {
  id: "emp-1",
  authUserId: "auth-1",
  nik: "KRY001",
  fullName: "Operator Gudang",
  email: null,
  departmentId: "dept-wh",
  managerId: "emp-spv",
  role: "employee",
  status: "active",
  mustChangePassword: false,
};

describe("shared/lib/password & rbac", () => {
  it("enforces password policy and hashes/verifies with Argon2id", async () => {
    expect(() => validatePasswordPolicy("Ab1")).toThrow(ValidationError);
    expect(() => validatePasswordPolicy("onlyletters")).toThrow(ValidationError);
    expect(() => validatePasswordPolicy("12345678")).toThrow(ValidationError);
    expect(() => validatePasswordPolicy("Serak2026")).not.toThrow();

    const hash = await hashPassword("Serak2026");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hash, "Serak2026")).toBe(true);
    expect(await verifyPassword(hash, "WrongPass1")).toBe(false);
  });

  it("rejects unauthenticated requests with 401 AuthError", async () => {
    await expect(
      requireActiveEmployee({
        headers: new Headers(),
        deps: {
          getAuthUserId: async () => null,
          findEmployeeByAuthUserId: async () => ACTIVE_EMPLOYEE,
          revokeSessions: vi.fn(),
        },
      }),
    ).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
  });

  it.each(["frozen", "resigned", "terminated"] as const)(
    "blocks %s employees with neutral message and revokes all active sessions",
    async (status) => {
      const revokeSessions = vi.fn().mockResolvedValue(2);

      await expect(
        requireActiveEmployee({
          headers: new Headers(),
          deps: {
            getAuthUserId: async () => "auth-inactive",
            findEmployeeByAuthUserId: async () => ({
              ...ACTIVE_EMPLOYEE,
              authUserId: "auth-inactive",
              status,
            }),
            revokeSessions,
          },
        }),
      ).rejects.toMatchObject({
        status: 403,
        code: "ACCOUNT_INACTIVE",
        message: NEUTRAL_INACTIVE_MESSAGE,
      });

      expect(revokeSessions).toHaveBeenCalledWith("auth-inactive");
    },
  );

  it("enforces mustChangePassword unless explicitly allowed", async () => {
    const deps = {
      getAuthUserId: async () => "auth-1",
      findEmployeeByAuthUserId: async () => ({
        ...ACTIVE_EMPLOYEE,
        mustChangePassword: true,
      }),
      revokeSessions: vi.fn(),
    };

    await expect(
      requireActiveEmployee({ headers: new Headers(), deps }),
    ).rejects.toMatchObject({
      status: 403,
      code: "PASSWORD_CHANGE_REQUIRED",
    });

    const allowed = await requireActiveEmployee({
      headers: new Headers(),
      allowMustChangePassword: true,
      deps,
    });
    expect(allowed.id).toBe("emp-1");
    expect(allowed.mustChangePassword).toBe(true);
  });

  it("enforces role checks and returns clean ActiveEmployeeSession", async () => {
    const deps = {
      getAuthUserId: async () => "auth-1",
      findEmployeeByAuthUserId: async () => ACTIVE_EMPLOYEE,
      revokeSessions: vi.fn(),
    };

    await expect(
      requireActiveEmployee({
        roles: ["hr_ga", "admin"],
        headers: new Headers(),
        deps,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const session = await requireActiveEmployee({
      roles: ["employee", "lead"],
      headers: new Headers(),
      deps,
    });
    expect(session.status).toBe("active");
    expect("hrNotes" in session).toBe(false);
    expect("exitReason" in session).toBe(false);
    expect("rehireEligible" in session).toBe(false);
  });

  it("prevents IDOR with assertOwnerOrRoles and strips sensitive HR fields per UU PDP", () => {
    const employeeSession = { ...ACTIVE_EMPLOYEE, status: "active" as const };
    const hrSession = {
      ...ACTIVE_EMPLOYEE,
      id: "emp-hr",
      role: "hr_ga" as const,
      status: "active" as const,
    };

    expect(() => assertOwnerOrRoles(employeeSession, "emp-1")).not.toThrow();
    expect(() => assertOwnerOrRoles(employeeSession, "emp-2")).toThrow(
      ForbiddenError,
    );
    expect(() => assertOwnerOrRoles(hrSession, "emp-2")).not.toThrow();

    expect(canReadSensitiveHrFields("employee")).toBe(false);
    expect(canReadSensitiveHrFields("lead")).toBe(false);
    expect(canReadSensitiveHrFields("hr_ga")).toBe(true);
    expect(canReadSensitiveHrFields("admin")).toBe(true);

    const rawRecord = {
      id: "emp-9",
      fullName: "Budi",
      hrNotes: "Rahasia HR",
      exitReason: "Alasan keluar sensitif",
      rehireEligible: "review",
    };

    expect(stripSensitiveEmployeeFields(rawRecord, "employee")).toEqual({
      id: "emp-9",
      fullName: "Budi",
    });
    expect(stripSensitiveEmployeeFields(rawRecord, "lead")).toEqual({
      id: "emp-9",
      fullName: "Budi",
    });
    expect(stripSensitiveEmployeeFields(rawRecord, "hr_ga")).toEqual(rawRecord);
    expect(stripSensitiveEmployeeFields(rawRecord, "admin")).toEqual(rawRecord);
    expect(new AuthError()).toBeInstanceOf(Error);
  });
});
