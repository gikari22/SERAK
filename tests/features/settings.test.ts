import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_APPROVAL_RULES,
  DEFAULT_ASSET_LOAN_POLICY,
  DEFAULT_TICKET_SLA_HOURS,
} from "@/shared/constants/defaults";
import {
  approvalRulesFormSchema,
  assetCategoryOverrideSchema,
  assetLoanPolicySchema,
  ticketSlaHoursSchema,
} from "@/features/settings/schemas";
import {
  resolveEffectiveAssetLoanPolicy,
  updateGlobalAssetLoanPolicy,
  type SettingsServiceDeps,
} from "@/features/settings/service";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";

const ADMIN_ACTOR: ActiveEmployeeSession = {
  id: "emp-adm",
  authUserId: "auth-adm",
  nik: "ADM001",
  fullName: "Admin Sistem",
  email: "admin@serak.local",
  departmentId: "dept-it",
  managerId: null,
  role: "admin",
  status: "active",
  mustChangePassword: false,
};

describe("features/settings", () => {
  it("resolves effective asset loan policy with global fallback, partial override, and fineEnabled=false", () => {
    // No override -> uses global default
    expect(resolveEffectiveAssetLoanPolicy(DEFAULT_ASSET_LOAN_POLICY, null)).toEqual({
      maxLoanDays: 7,
      fineEnabled: true,
      dailyFine: 10000,
      gracePeriodDays: 0,
    });

    // Partial override -> only filled fields override global
    expect(
      resolveEffectiveAssetLoanPolicy(DEFAULT_ASSET_LOAN_POLICY, {
        dailyFineOverride: "25000.00",
        maxLoanDaysOverride: 3,
        gracePeriodDaysOverride: null,
      }),
    ).toEqual({
      maxLoanDays: 3,
      fineEnabled: true,
      dailyFine: 25000,
      gracePeriodDays: 0,
    });

    // Disabled global fine forces effective dailyFine to 0 even if category override exists
    expect(
      resolveEffectiveAssetLoanPolicy(
        { ...DEFAULT_ASSET_LOAN_POLICY, fineEnabled: false },
        {
          dailyFineOverride: "25000.00",
          maxLoanDaysOverride: null,
          gracePeriodDaysOverride: 2,
        },
      ),
    ).toEqual({
      maxLoanDays: 7,
      fineEnabled: false,
      dailyFine: 0,
      gracePeriodDays: 2,
    });
  });

  it("validates asset loan policy, category overrides, approval rules, and ticket SLA ordering", () => {
    expect(
      assetLoanPolicySchema.safeParse({
        maxLoanDays: 0,
        fineEnabled: true,
        defaultDailyFine: 10000,
        gracePeriodDays: 0,
      }).success,
    ).toBe(false);

    expect(
      assetLoanPolicySchema.safeParse({
        maxLoanDays: 91,
        fineEnabled: true,
        defaultDailyFine: 10000,
        gracePeriodDays: 0,
      }).success,
    ).toBe(false);

    expect(
      assetLoanPolicySchema.safeParse({
        maxLoanDays: 7,
        fineEnabled: true,
        defaultDailyFine: -500,
        gracePeriodDays: 0,
      }).success,
    ).toBe(false);

    // Empty override strings convert cleanly to null
    const catParsed = assetCategoryOverrideSchema.parse({
      name: "Alat Berat Gudang",
      dailyFineOverride: "",
      maxLoanDaysOverride: "3",
      gracePeriodDaysOverride: "",
    });
    expect(catParsed).toEqual({
      id: undefined,
      name: "Alat Berat Gudang",
      dailyFineOverride: null,
      maxLoanDaysOverride: 3,
      gracePeriodDaysOverride: null,
    });

    // Negative override rejected
    expect(
      assetCategoryOverrideSchema.safeParse({
        name: "Laptop",
        dailyFineOverride: "-100",
        maxLoanDaysOverride: "",
        gracePeriodDaysOverride: "",
      }).success,
    ).toBe(false);

    // Approval rules: escalate must be > warning
    expect(
      approvalRulesFormSchema.safeParse({
        rules: DEFAULT_APPROVAL_RULES.map((r) => ({
          requestType: r.requestType,
          warningAfterMinutes: r.warningAfterMinutes,
          escalateAfterMinutes: r.escalateAfterMinutes,
          isActive: true,
        })),
      }).success,
    ).toBe(true);

    expect(
      approvalRulesFormSchema.safeParse({
        rules: [
          {
            requestType: "permit",
            warningAfterMinutes: 240,
            escalateAfterMinutes: 120,
            isActive: true,
          },
        ],
      }).success,
    ).toBe(false);

    // Custom valid leave rule (12h / 36h)
    expect(
      approvalRulesFormSchema.safeParse({
        rules: [
          {
            requestType: "leave",
            warningAfterMinutes: 720,
            escalateAfterMinutes: 2160,
            isActive: true,
          },
        ],
      }).success,
    ).toBe(true);

    // Ticket SLA ordering
    expect(ticketSlaHoursSchema.safeParse(DEFAULT_TICKET_SLA_HOURS).success).toBe(true);
    expect(
      ticketSlaHoursSchema.safeParse({
        urgent: 24,
        high: 12,
        medium: 48,
        low: 120,
      }).success,
    ).toBe(false);
  });

  it("writes audit log with beforeData and afterData when updating global asset policy", async () => {
    const saveGlobalAssetPolicy = vi.fn().mockResolvedValue(undefined);
    const writeAudit = vi.fn().mockResolvedValue(undefined);
    const deps: SettingsServiceDeps = {
      getGlobalAssetPolicy: async () => DEFAULT_ASSET_LOAN_POLICY,
      saveGlobalAssetPolicy,
      writeAudit,
    };

    const updated = await updateGlobalAssetLoanPolicy(
      ADMIN_ACTOR,
      {
        maxLoanDays: 10,
        fineEnabled: true,
        defaultDailyFine: 15000,
        gracePeriodDays: 1,
      },
      deps,
    );

    expect(updated).toEqual({
      maxLoanDays: 10,
      fineEnabled: true,
      defaultDailyFine: 15000,
      gracePeriodDays: 1,
    });
    expect(saveGlobalAssetPolicy).toHaveBeenCalledWith(updated, ADMIN_ACTOR.id);
    expect(writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorEmployeeId: ADMIN_ACTOR.id,
        actorRole: "admin",
        action: "SETTING_ASSET_POLICY_UPDATE",
        entityType: "system_settings",
        entityId: "asset_loan_policy",
        beforeData: DEFAULT_ASSET_LOAN_POLICY,
        afterData: updated,
      }),
    );
  });
});
