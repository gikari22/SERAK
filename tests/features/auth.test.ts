import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  NEUTRAL_INACTIVE_MESSAGE,
  NEUTRAL_INVALID_LOGIN_MESSAGE,
} from "@/shared/constants/roles";
import { hashPassword } from "@/shared/lib/password";
import { clearRateLimit } from "@/shared/lib/rate-limit";
import {
  changeEmployeePassword,
  loginWithNikOrEmail,
  type AuthAccountCandidate,
  type AuthServiceDeps,
  type ChangePasswordDeps,
} from "@/features/auth/service";
import { changePasswordSchema, loginSchema } from "@/features/auth/schemas";

describe("features/auth", () => {
  const rateLimitKey = "login:ip-test:kry001";

  beforeEach(() => {
    clearRateLimit("login:ip-test:kry001");
    clearRateLimit("login:ip-test:admin@serak.local");
    clearRateLimit("login:ip-test:unknown999");
  });

  it("validates loginSchema and changePasswordSchema", () => {
    expect(loginSchema.safeParse({ identifier: "", password: "" }).success).toBe(false);
    expect(
      loginSchema.safeParse({ identifier: "KRY001", password: "Password1" })
        .success,
    ).toBe(true);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword1",
        newPassword: "OldPassword1",
        confirmPassword: "OldPassword1",
      }).success,
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword1",
        newPassword: "NewPassword2",
        confirmPassword: "Mismatch2",
      }).success,
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword1",
        newPassword: "NewPassword2",
        confirmPassword: "NewPassword2",
      }).success,
    ).toBe(true);
  });

  it("logs in active employee via NIK (case-insensitive) and office email, routing based on mustChangePassword", async () => {
    const passwordHash = await hashPassword("SerakInit2026!");
    const kryCandidate: AuthAccountCandidate = {
      employeeId: "emp-kry",
      authUserId: "auth-kry",
      nik: "KRY001",
      fullName: "Operator Gudang",
      email: null,
      authUserEmail: "kry001@internal.serak.local",
      passwordHash,
      role: "employee",
      status: "active",
      mustChangePassword: true,
    };
    const createSession = vi.fn().mockResolvedValue(undefined);
    const writeAudit = vi.fn().mockResolvedValue(undefined);

    const deps: AuthServiceDeps = {
      findAccountByIdentifier: vi.fn().mockImplementation(async (id: string) =>
        id.toLowerCase() === "kry001"
          ? kryCandidate
          : {
              ...kryCandidate,
              employeeId: "emp-adm",
              authUserId: "auth-adm",
              nik: "ADM001",
              email: "admin@serak.local",
              authUserEmail: "admin@serak.local",
              role: "admin",
              mustChangePassword: false,
            },
      ),
      createSession,
      revokeSessions: vi.fn(),
      writeAudit,
    };

    const kryResult = await loginWithNikOrEmail(
      {
        identifier: "kry001",
        password: "SerakInit2026!",
        ipAddress: "ip-test",
        userAgent: "vitest",
      },
      deps,
    );
    expect(kryResult).toEqual({
      ok: true,
      redirectTo: "/change-password",
    });
    expect(createSession).toHaveBeenCalledWith(
      "kry001@internal.serak.local",
      "SerakInit2026!",
    );
    expect(writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "AUTH_LOGIN_SUCCESS",
        actorEmployeeId: "emp-kry",
      }),
    );

    const admResult = await loginWithNikOrEmail(
      {
        identifier: "admin@serak.local",
        password: "SerakInit2026!",
        ipAddress: "ip-test",
        userAgent: "vitest",
      },
      deps,
    );
    expect(admResult).toEqual({
      ok: true,
      redirectTo: "/dashboard",
    });
  });

  it("returns generic error on unknown identifier or wrong password and rate-limits after 5 failures", async () => {
    const passwordHash = await hashPassword("SerakInit2026!");
    const findAccountByIdentifier = vi.fn().mockResolvedValue({
      employeeId: "emp-kry",
      authUserId: "auth-kry",
      nik: "KRY001",
      fullName: "Operator Gudang",
      email: null,
      authUserEmail: "kry001@internal.serak.local",
      passwordHash,
      role: "employee",
      status: "active",
      mustChangePassword: false,
    });
    const writeAudit = vi.fn().mockResolvedValue(undefined);
    const deps: AuthServiceDeps = {
      findAccountByIdentifier,
      createSession: vi.fn(),
      revokeSessions: vi.fn(),
      writeAudit,
    };

    for (let i = 0; i < 5; i += 1) {
      const fail = await loginWithNikOrEmail(
        {
          identifier: "KRY001",
          password: "WrongPassword1",
          ipAddress: "ip-test",
          userAgent: "vitest",
        },
        deps,
      );
      expect(fail.ok).toBe(false);
      if (!fail.ok) {
        expect(fail.error).toBe(NEUTRAL_INVALID_LOGIN_MESSAGE);
      }
    }

    findAccountByIdentifier.mockClear();
    const blocked = await loginWithNikOrEmail(
      {
        identifier: "KRY001",
        password: "SerakInit2026!",
        ipAddress: "ip-test",
        userAgent: "vitest",
      },
      deps,
    );
    expect(blocked.ok).toBe(false);
    expect(findAccountByIdentifier).not.toHaveBeenCalled();
    clearRateLimit(rateLimitKey);

    // Unknown user also gets generic error
    findAccountByIdentifier.mockResolvedValueOnce(null);
    const unknown = await loginWithNikOrEmail(
      {
        identifier: "UNKNOWN999",
        password: "WrongPassword1",
        ipAddress: "ip-test",
        userAgent: "vitest",
      },
      deps,
    );
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.error).toBe(NEUTRAL_INVALID_LOGIN_MESSAGE);
    }
    expect(writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "AUTH_LOGIN_FAIL" }),
    );
  });

  it.each(["frozen", "resigned", "terminated"] as const)(
    "blocks %s account with neutral message, revokes sessions, and logs AUTH_LOGIN_BLOCKED_INACTIVE",
    async (status) => {
      const passwordHash = await hashPassword("SerakInit2026!");
      const revokeSessions = vi.fn().mockResolvedValue(1);
      const writeAudit = vi.fn().mockResolvedValue(undefined);
      const createSession = vi.fn();

      const result = await loginWithNikOrEmail(
        {
          identifier: "KRY001",
          password: "SerakInit2026!",
          ipAddress: "ip-test",
          userAgent: "vitest",
        },
        {
          findAccountByIdentifier: async () => ({
            employeeId: "emp-kry",
            authUserId: "auth-kry",
            nik: "KRY001",
            fullName: "Operator Gudang",
            email: null,
            authUserEmail: "kry001@internal.serak.local",
            passwordHash,
            role: "employee",
            status,
            mustChangePassword: false,
          }),
          createSession,
          revokeSessions,
          writeAudit,
        },
      );

      expect(result).toEqual({
        ok: false,
        error: NEUTRAL_INACTIVE_MESSAGE,
      });
      expect(createSession).not.toHaveBeenCalled();
      expect(revokeSessions).toHaveBeenCalledWith("auth-kry");
      expect(writeAudit).toHaveBeenCalledWith(
        expect.objectContaining({ action: "AUTH_LOGIN_BLOCKED_INACTIVE" }),
      );
    },
  );

  it("changes password, clears mustChangePassword, revokes other sessions, and logs audit", async () => {
    const oldHash = await hashPassword("OldPassword1");
    const updatePasswordAndClearFlag = vi.fn().mockResolvedValue(undefined);
    const writeAudit = vi.fn().mockResolvedValue(undefined);

    const deps: ChangePasswordDeps = {
      getCurrentPasswordHash: async () => oldHash,
      updatePasswordAndClearFlag,
      writeAudit,
    };

    const wrongCurrent = await changeEmployeePassword(
      {
        actor: {
          id: "emp-1",
          authUserId: "auth-1",
          nik: "KRY001",
          fullName: "Operator Gudang",
          email: null,
          departmentId: "dept-wh",
          managerId: null,
          role: "employee",
          status: "active",
          mustChangePassword: true,
        },
        currentPassword: "WrongPassword1",
        newPassword: "NewPassword2",
        confirmPassword: "NewPassword2",
        currentSessionId: "sess-keep",
        ipAddress: "127.0.0.1",
        userAgent: "vitest",
      },
      deps,
    );
    expect(wrongCurrent.ok).toBe(false);
    expect(updatePasswordAndClearFlag).not.toHaveBeenCalled();

    const okResult = await changeEmployeePassword(
      {
        actor: {
          id: "emp-1",
          authUserId: "auth-1",
          nik: "KRY001",
          fullName: "Operator Gudang",
          email: null,
          departmentId: "dept-wh",
          managerId: null,
          role: "employee",
          status: "active",
          mustChangePassword: true,
        },
        currentPassword: "OldPassword1",
        newPassword: "NewPassword2",
        confirmPassword: "NewPassword2",
        currentSessionId: "sess-keep",
        ipAddress: "127.0.0.1",
        userAgent: "vitest",
      },
      deps,
    );
    expect(okResult).toEqual({ ok: true });
    expect(updatePasswordAndClearFlag).toHaveBeenCalledWith(
      expect.objectContaining({
        employeeId: "emp-1",
        authUserId: "auth-1",
        currentSessionId: "sess-keep",
        newPasswordHash: expect.stringMatching(/^\$argon2id\$/),
      }),
    );
    expect(writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "AUTH_PASSWORD_CHANGED" }),
    );
  });
});
