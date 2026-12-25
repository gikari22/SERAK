import { describe, expect, it, vi } from "vitest";
import { auditLogs } from "@/db/schema";
import { logAudit, sanitizeAuditPayload } from "@/shared/lib/audit";
import { ValidationError } from "@/shared/lib/errors";
import type { DbOrTx } from "@/db";

describe("shared/lib/audit", () => {
  it("redacts sensitive keys recursively while preserving business fields", () => {
    const sanitized = sanitizeAuditPayload({
      nik: "KRY001",
      password: "secret-value",
      nested: {
        passwordHash: "$argon2id$...",
        newPassword: "NewPassword123",
        accessToken: "tok_123",
        refreshToken: "ref_123",
        clientSecret: "sec_123",
        authorization: "Bearer xyz",
        cookie: "sid=abc",
        note: "Aman disimpan",
      },
      items: [{ apiKey: "k-1", label: "Laptop" }],
    });

    expect(sanitized).toEqual({
      nik: "KRY001",
      password: "[REDACTED]",
      nested: {
        passwordHash: "[REDACTED]",
        newPassword: "[REDACTED]",
        accessToken: "[REDACTED]",
        refreshToken: "[REDACTED]",
        clientSecret: "[REDACTED]",
        authorization: "[REDACTED]",
        cookie: "[REDACTED]",
        note: "Aman disimpan",
      },
      items: [{ apiKey: "[REDACTED]", label: "Laptop" }],
    });
  });

  it("rejects empty action or entityType with ValidationError", async () => {
    const mockExecutor = {
      insert: vi.fn(),
    } as unknown as DbOrTx;

    await expect(
      logAudit({ action: "  ", entityType: "employees" }, mockExecutor),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      logAudit({ action: "EMPLOYEE_FREEZE", entityType: "" }, mockExecutor),
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mockExecutor.insert).not.toHaveBeenCalled();
  });

  it("inserts sanitized payload into audit_logs using provided executor", async () => {
    const values = vi.fn().mockResolvedValue(undefined);
    const insert = vi.fn().mockReturnValue({ values });
    const mockExecutor = { insert } as unknown as DbOrTx;

    await logAudit(
      {
        actorEmployeeId: "emp-1",
        actorRole: "admin",
        action: "SETTING_UPDATE",
        entityType: "system_settings",
        entityId: "asset_loan_policy",
        beforeData: { defaultDailyFine: 5000, password: "old" },
        afterData: { defaultDailyFine: 10000, token: "new-tok" },
        ipAddress: "127.0.0.1",
        userAgent: "vitest",
      },
      mockExecutor,
    );

    expect(insert).toHaveBeenCalledWith(auditLogs);
    expect(values).toHaveBeenCalledWith({
      actorEmployeeId: "emp-1",
      actorRole: "admin",
      action: "SETTING_UPDATE",
      entityType: "system_settings",
      entityId: "asset_loan_policy",
      beforeData: { defaultDailyFine: 5000, password: "[REDACTED]" },
      afterData: { defaultDailyFine: 10000, token: "[REDACTED]" },
      ipAddress: "127.0.0.1",
      userAgent: "vitest",
    });
  });
});
