import { describe, expect, it } from "vitest";
import { buildSeedPayload } from "@/db/seed";
import { ValidationError } from "@/shared/lib/errors";

describe("db/seed", () => {
  it("builds complete initial seed payload across departments, settings, approval rules, and 20 seeded accounts", () => {
    const payload = buildSeedPayload({
      initialPassword: "SerakInit2026",
      currentYear: 2026,
    });

    expect(payload.departments.map((d) => d.code)).toEqual([
      "IT",
      "HRGA",
      "WH",
      "OPS",
      "FIN",
    ]);

    expect(payload.systemSettings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: "asset_loan_policy",
          valueJson: {
            maxLoanDays: 7,
            fineEnabled: true,
            defaultDailyFine: 10000,
            gracePeriodDays: 0,
          },
        }),
        expect.objectContaining({
          key: "ticket_sla_hours",
          valueJson: {
            urgent: 4,
            high: 24,
            medium: 48,
            low: 120,
          },
        }),
        expect.objectContaining({
          key: "hr_compensation_policy",
        }),
        expect.objectContaining({
          key: "enabled_modules",
          valueJson: {
            hr_requests: true,
            approvals: true,
            assets: true,
            tickets: true,
            announcements: true,
            analytics: true,
            chatter: true,
          },
        }),
      ]),
    );

    expect(payload.approvalRules).toEqual([
      {
        requestType: "permit",
        warningAfterMinutes: 120,
        escalateAfterMinutes: 240,
      },
      {
        requestType: "overtime",
        warningAfterMinutes: 180,
        escalateAfterMinutes: 360,
      },
      {
        requestType: "attendance_fix",
        warningAfterMinutes: 720,
        escalateAfterMinutes: 1440,
      },
      {
        requestType: "leave",
        warningAfterMinutes: 1440,
        escalateAfterMinutes: 2880,
      },
    ]);

    expect(payload.accounts).toHaveLength(20);
    expect(payload.accounts.map((a) => `${a.nik}:${a.role}`)).toEqual(
      expect.arrayContaining([
        "ADM001:admin",
        "HRG001:hr_ga",
        "SPV001:lead",
        "KRY001:employee",
      ]),
    );

    const contractTypes = new Set(payload.accounts.map((a) => a.contractType));
    expect(contractTypes).toEqual(new Set(["harian_lepas", "pkwt", "pkwtt"]));

    const warehouseEmployee = payload.accounts.find((a) => a.nik === "KRY001");
    expect(warehouseEmployee?.email).toBeNull();
    expect(warehouseEmployee?.authEmail).toBe("kry001@internal.serak.local");
    expect(warehouseEmployee?.managerNik).toBe("SPV001");
    expect(warehouseEmployee?.mustChangePassword).toBe(true);
    expect(warehouseEmployee?.isSystemOwner).toBe(false);

    const systemOwners = payload.accounts.filter((a) => a.isSystemOwner);
    expect(systemOwners).toHaveLength(1);
    expect(systemOwners[0]?.nik).toBe("ADM001");
    expect(systemOwners[0]?.role).toBe("admin");
    expect(payload.currentYear).toBe(2026);
  });

  it("rejects weak initial password", () => {
    expect(() => buildSeedPayload({ initialPassword: "weak" })).toThrow(
      ValidationError,
    );
    expect(() => buildSeedPayload({ initialPassword: "onlyletters" })).toThrow(
      ValidationError,
    );
  });
});