import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { approvalRules, assetCategories, systemSettings } from "@/db/schema";
import {
  SYSTEM_SETTING_KEYS,
  type AssetLoanPolicySetting,
  type HrCompensationPolicySetting,
  type TicketSlaHoursSetting,
} from "@/shared/constants/defaults";
import { logAudit, type AuditLogInput } from "@/shared/lib/audit";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import {
  approvalRulesFormSchema,
  assetCategoryOverrideSchema,
  assetLoanPolicySchema,
  hrCompensationPolicySchema,
  ticketSlaHoursSchema,
} from "@/features/settings/schemas";
import {
  getGlobalAssetLoanPolicy,
  getHrCompensationPolicySettings,
  getTicketSlaSettings,
  listApprovalRules,
} from "@/features/settings/queries";
import type {
  ApprovalRuleRecord,
  AssetCategoryPolicyOverride,
  AssetCategoryRecord,
  EffectiveAssetLoanPolicy,
} from "@/features/settings/types";

export interface SettingsServiceDeps {
  getGlobalAssetPolicy: () => Promise<AssetLoanPolicySetting>;
  saveGlobalAssetPolicy: (
    value: AssetLoanPolicySetting,
    updatedBy: string,
  ) => Promise<void>;
  writeAudit: (entry: AuditLogInput) => Promise<void>;
}

function assertAdmin(actor: ActiveEmployeeSession): void {
  if (actor.role !== "admin") {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Hanya Admin IT yang dapat mengubah pengaturan sistem",
    );
  }
}

function assertApprovalRulesEditor(actor: ActiveEmployeeSession): void {
  if (actor.role !== "admin" && actor.role !== "hr_ga") {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Hanya Admin IT atau HR & GA yang dapat mengubah aturan eskalasi approval",
    );
  }
}

export function resolveEffectiveAssetLoanPolicy(
  globalPolicy: AssetLoanPolicySetting,
  category?: AssetCategoryPolicyOverride | null,
): EffectiveAssetLoanPolicy {
  const maxLoanDays =
    category?.maxLoanDaysOverride !== null &&
    category?.maxLoanDaysOverride !== undefined
      ? category.maxLoanDaysOverride
      : globalPolicy.maxLoanDays;

  const gracePeriodDays =
    category?.gracePeriodDaysOverride !== null &&
    category?.gracePeriodDaysOverride !== undefined
      ? category.gracePeriodDaysOverride
      : globalPolicy.gracePeriodDays;

  const rawDailyFine =
    category?.dailyFineOverride !== null &&
    category?.dailyFineOverride !== undefined
      ? Number(category.dailyFineOverride)
      : globalPolicy.defaultDailyFine;

  return {
    maxLoanDays,
    fineEnabled: globalPolicy.fineEnabled,
    dailyFine: globalPolicy.fineEnabled ? rawDailyFine : 0,
    gracePeriodDays,
  };
}

export async function updateGlobalAssetLoanPolicy(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
  deps?: SettingsServiceDeps,
): Promise<AssetLoanPolicySetting> {
  assertAdmin(actor);
  const parsed = assetLoanPolicySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Kebijakan aset tidak valid",
    );
  }

  const resolvedDeps: SettingsServiceDeps = deps ?? {
    getGlobalAssetPolicy: getGlobalAssetLoanPolicy,
    saveGlobalAssetPolicy: async (value, updatedBy) => {
      await getDb()
        .insert(systemSettings)
        .values({
          key: SYSTEM_SETTING_KEYS.ASSET_LOAN_POLICY,
          valueJson: value,
          updatedBy,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: {
            valueJson: value,
            updatedBy,
            updatedAt: new Date(),
          },
        });
    },
    writeAudit: (entry) => logAudit(entry),
  };

  const before = await resolvedDeps.getGlobalAssetPolicy();
  await resolvedDeps.saveGlobalAssetPolicy(parsed.data, actor.id);
  await resolvedDeps.writeAudit({
    actorEmployeeId: actor.id,
    actorRole: actor.role,
    action: "SETTING_ASSET_POLICY_UPDATE",
    entityType: "system_settings",
    entityId: SYSTEM_SETTING_KEYS.ASSET_LOAN_POLICY,
    beforeData: { ...before },
    afterData: { ...parsed.data },
  });

  return parsed.data;
}

export async function upsertAssetCategoryOverride(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
): Promise<AssetCategoryRecord> {
  assertAdmin(actor);
  const parsed = assetCategoryOverrideSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Override kategori aset tidak valid",
    );
  }

  const db = getDb();
  const data = parsed.data;
  const fineString =
    data.dailyFineOverride === null ? null : data.dailyFineOverride.toFixed(2);

  return db.transaction(async (tx) => {
    let beforeData: Record<string, unknown> | null = null;
    let saved: typeof assetCategories.$inferSelect;

    if (data.id) {
      const [existing] = await tx
        .select()
        .from(assetCategories)
        .where(eq(assetCategories.id, data.id))
        .limit(1);

      if (!existing) {
        throw new ValidationError("Kategori aset tidak ditemukan");
      }

      beforeData = {
        name: existing.name,
        dailyFineOverride: existing.dailyFineOverride,
        maxLoanDaysOverride: existing.maxLoanDaysOverride,
        gracePeriodDaysOverride: existing.gracePeriodDaysOverride,
        maintenanceDepartmentId: existing.maintenanceDepartmentId,
      };

      const nextMaintenanceDepartmentId =
        data.maintenanceDepartmentId !== undefined
          ? data.maintenanceDepartmentId
          : existing.maintenanceDepartmentId;

      const [updated] = await tx
        .update(assetCategories)
        .set({
          name: data.name,
          dailyFineOverride: fineString,
          maxLoanDaysOverride: data.maxLoanDaysOverride,
          gracePeriodDaysOverride: data.gracePeriodDaysOverride,
          maintenanceDepartmentId: nextMaintenanceDepartmentId,
          updatedAt: new Date(),
        })
        .where(eq(assetCategories.id, data.id))
        .returning();
      saved = updated;
    } else {
      const [inserted] = await tx
        .insert(assetCategories)
        .values({
          name: data.name,
          dailyFineOverride: fineString,
          maxLoanDaysOverride: data.maxLoanDaysOverride,
          gracePeriodDaysOverride: data.gracePeriodDaysOverride,
          maintenanceDepartmentId: data.maintenanceDepartmentId ?? null,
          updatedAt: new Date(),
        })
        .returning();
      saved = inserted;
    }

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: data.id
          ? "SETTING_ASSET_CATEGORY_UPDATE"
          : "SETTING_ASSET_CATEGORY_CREATE",
        entityType: "asset_categories",
        entityId: saved.id,
        beforeData,
        afterData: {
          name: saved.name,
          dailyFineOverride: saved.dailyFineOverride,
          maxLoanDaysOverride: saved.maxLoanDaysOverride,
          gracePeriodDaysOverride: saved.gracePeriodDaysOverride,
          maintenanceDepartmentId: saved.maintenanceDepartmentId,
        },
      },
      tx,
    );

    return {
      id: saved.id,
      name: saved.name,
      dailyFineOverride: saved.dailyFineOverride,
      maxLoanDaysOverride: saved.maxLoanDaysOverride,
      gracePeriodDaysOverride: saved.gracePeriodDaysOverride,
      maintenanceDepartmentId: saved.maintenanceDepartmentId ?? null,
      updatedAt: saved.updatedAt.toISOString(),
    };
  });
}

export async function updateApprovalEscalationRules(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
): Promise<ApprovalRuleRecord[]> {
  assertApprovalRulesEditor(actor);
  const parsed = approvalRulesFormSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Aturan eskalasi tidak valid",
    );
  }

  const db = getDb();
  const beforeRules = await listApprovalRules();

  return db.transaction(async (tx) => {
    const savedRules: ApprovalRuleRecord[] = [];

    for (const rule of parsed.data.rules) {
      const escalationHours =
        rule.escalationHours ??
        Math.max(1, Math.min(720, Math.round(rule.escalateAfterMinutes / 60)));

      const [row] = await tx
        .insert(approvalRules)
        .values({
          requestType: rule.requestType,
          warningAfterMinutes: rule.warningAfterMinutes,
          escalateAfterMinutes: rule.escalateAfterMinutes,
          escalationHours,
          isActive: rule.isActive,
          updatedBy: actor.id,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: approvalRules.requestType,
          set: {
            warningAfterMinutes: rule.warningAfterMinutes,
            escalateAfterMinutes: rule.escalateAfterMinutes,
            escalationHours,
            isActive: rule.isActive,
            updatedBy: actor.id,
            updatedAt: new Date(),
          },
        })
        .returning({
          id: approvalRules.id,
          requestType: approvalRules.requestType,
          warningAfterMinutes: approvalRules.warningAfterMinutes,
          escalateAfterMinutes: approvalRules.escalateAfterMinutes,
          escalationHours: approvalRules.escalationHours,
          isActive: approvalRules.isActive,
        });

      savedRules.push(row);
    }

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "SETTING_APPROVAL_RULES_UPDATE",
        entityType: "approval_rules",
        beforeData: { rules: beforeRules },
        afterData: { rules: savedRules },
      },
      tx,
    );

    return savedRules;
  });
}

export async function updateTicketSlaSettings(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
): Promise<TicketSlaHoursSetting> {
  assertAdmin(actor);
  const parsed = ticketSlaHoursSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Pengaturan SLA tiket tidak valid",
    );
  }

  const db = getDb();
  const before = await getTicketSlaSettings();

  await db.transaction(async (tx) => {
    await tx
      .insert(systemSettings)
      .values({
        key: SYSTEM_SETTING_KEYS.TICKET_SLA_HOURS,
        valueJson: parsed.data,
        updatedBy: actor.id,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: {
          valueJson: parsed.data,
          updatedBy: actor.id,
          updatedAt: new Date(),
        },
      });

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "SETTING_TICKET_SLA_UPDATE",
        entityType: "system_settings",
        entityId: SYSTEM_SETTING_KEYS.TICKET_SLA_HOURS,
        beforeData: { ...before },
        afterData: { ...parsed.data },
      },
      tx,
    );
  });

  return parsed.data;
}

export async function updateHrCompensationPolicySettings(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
): Promise<HrCompensationPolicySetting> {
  assertAdmin(actor);
  const parsed = hrCompensationPolicySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ??
        "Pengaturan kebijakan HR & tutup buku tidak valid",
    );
  }

  const db = getDb();
  const before = await getHrCompensationPolicySettings();
  const nextPolicy: HrCompensationPolicySetting = {
    ...before,
    payrollCutoffDay: parsed.data.payrollCutoffDay,
    byContractType: {
      harian_lepas: {
        ...before.byContractType.harian_lepas,
        overtimeHourlyRate: parsed.data.harianLepasOvertimeRate,
      },
      pkwt: {
        ...before.byContractType.pkwt,
        overtimeHourlyRate: parsed.data.pkwtOvertimeRate,
      },
      pkwtt: {
        ...before.byContractType.pkwtt,
        overtimeHourlyRate: parsed.data.pkwttOvertimeRate,
      },
    },
  };

  await db.transaction(async (tx) => {
    await tx
      .insert(systemSettings)
      .values({
        key: SYSTEM_SETTING_KEYS.HR_COMPENSATION_POLICY,
        valueJson: nextPolicy,
        updatedBy: actor.id,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: {
          valueJson: nextPolicy,
          updatedBy: actor.id,
          updatedAt: new Date(),
        },
      });

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "SETTING_HR_POLICY_UPDATE",
        entityType: "system_settings",
        entityId: SYSTEM_SETTING_KEYS.HR_COMPENSATION_POLICY,
        beforeData: { ...before },
        afterData: { ...nextPolicy },
      },
      tx,
    );
  });

  return nextPolicy;
}
