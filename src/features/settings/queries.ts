import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  approvalRules,
  assetCategories,
  departments,
  systemSettings,
} from "@/db/schema";
import {
  DEFAULT_APPROVAL_RULES,
  DEFAULT_ASSET_LOAN_POLICY,
  DEFAULT_HR_COMPENSATION_POLICY,
  DEFAULT_TICKET_SLA_HOURS,
  SYSTEM_SETTING_KEYS,
  type AssetLoanPolicySetting,
  type HrCompensationPolicySetting,
  type TicketSlaHoursSetting,
} from "@/shared/constants/defaults";
import {
  getDemoApprovalRules,
  getDemoSettingsAssetCategories,
  isDemoMode,
} from "@/shared/lib/demo";
import { normalizeHrCompensationPolicy } from "@/shared/lib/hr-rules";
import { getEnabledModules } from "@/features/feature-flags/queries";
import type {
  AdminSettingsBundle,
  ApprovalRuleRecord,
  AssetCategoryRecord,
} from "@/features/settings/types";

export async function getGlobalAssetLoanPolicy(): Promise<AssetLoanPolicySetting> {
  if (isDemoMode()) {
    return { ...DEFAULT_ASSET_LOAN_POLICY };
  }
  const [row] = await getDb()
    .select({ valueJson: systemSettings.valueJson })
    .from(systemSettings)
    .where(eq(systemSettings.key, SYSTEM_SETTING_KEYS.ASSET_LOAN_POLICY))
    .limit(1);

  if (!row?.valueJson || typeof row.valueJson !== "object") {
    return { ...DEFAULT_ASSET_LOAN_POLICY };
  }

  return {
    ...DEFAULT_ASSET_LOAN_POLICY,
    ...(row.valueJson as Partial<AssetLoanPolicySetting>),
  };
}

export async function getTicketSlaSettings(): Promise<TicketSlaHoursSetting> {
  if (isDemoMode()) {
    return { ...DEFAULT_TICKET_SLA_HOURS };
  }
  const [row] = await getDb()
    .select({ valueJson: systemSettings.valueJson })
    .from(systemSettings)
    .where(eq(systemSettings.key, SYSTEM_SETTING_KEYS.TICKET_SLA_HOURS))
    .limit(1);

  if (!row?.valueJson || typeof row.valueJson !== "object") {
    return { ...DEFAULT_TICKET_SLA_HOURS };
  }

  return {
    ...DEFAULT_TICKET_SLA_HOURS,
    ...(row.valueJson as Partial<TicketSlaHoursSetting>),
  };
}

export async function listAssetCategories(): Promise<AssetCategoryRecord[]> {
  if (isDemoMode()) {
    return getDemoSettingsAssetCategories();
  }
  const rows = await getDb()
    .select({
      id: assetCategories.id,
      name: assetCategories.name,
      dailyFineOverride: assetCategories.dailyFineOverride,
      maxLoanDaysOverride: assetCategories.maxLoanDaysOverride,
      gracePeriodDaysOverride: assetCategories.gracePeriodDaysOverride,
      maintenanceDepartmentId: assetCategories.maintenanceDepartmentId,
      maintenanceDepartmentCode: departments.code,
      maintenanceDepartmentName: departments.name,
      updatedAt: assetCategories.updatedAt,
    })
    .from(assetCategories)
    .leftJoin(
      departments,
      eq(assetCategories.maintenanceDepartmentId, departments.id),
    )
    .orderBy(asc(assetCategories.name));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    dailyFineOverride: row.dailyFineOverride,
    maxLoanDaysOverride: row.maxLoanDaysOverride,
    gracePeriodDaysOverride: row.gracePeriodDaysOverride,
    maintenanceDepartmentId: row.maintenanceDepartmentId ?? null,
    maintenanceDepartmentCode: row.maintenanceDepartmentCode ?? null,
    maintenanceDepartmentName: row.maintenanceDepartmentName ?? null,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function listApprovalRules(): Promise<ApprovalRuleRecord[]> {
  if (isDemoMode()) {
    return getDemoApprovalRules();
  }
  const rows = await getDb()
    .select({
      id: approvalRules.id,
      requestType: approvalRules.requestType,
      warningAfterMinutes: approvalRules.warningAfterMinutes,
      escalateAfterMinutes: approvalRules.escalateAfterMinutes,
      escalationHours: approvalRules.escalationHours,
      isActive: approvalRules.isActive,
    })
    .from(approvalRules);

  const orderMap = new Map(
    DEFAULT_APPROVAL_RULES.map((item, idx) => [item.requestType, idx]),
  );

  return rows.sort(
    (a, b) =>
      (orderMap.get(a.requestType) ?? 99) - (orderMap.get(b.requestType) ?? 99),
  );
}

export async function getHrCompensationPolicySettings(): Promise<HrCompensationPolicySetting> {
  if (isDemoMode()) {
    return normalizeHrCompensationPolicy(DEFAULT_HR_COMPENSATION_POLICY);
  }
  const [row] = await getDb()
    .select({ valueJson: systemSettings.valueJson })
    .from(systemSettings)
    .where(eq(systemSettings.key, SYSTEM_SETTING_KEYS.HR_COMPENSATION_POLICY))
    .limit(1);

  if (!row?.valueJson || typeof row.valueJson !== "object") {
    return normalizeHrCompensationPolicy(DEFAULT_HR_COMPENSATION_POLICY);
  }

  return normalizeHrCompensationPolicy(
    row.valueJson as Partial<HrCompensationPolicySetting>,
  );
}

export async function getAdminSettingsBundle(): Promise<AdminSettingsBundle> {
  const [
    assetLoanPolicy,
    categories,
    rules,
    ticketSlaHours,
    hrCompensationPolicy,
    enabledModules,
  ] = await Promise.all([
    getGlobalAssetLoanPolicy(),
    listAssetCategories(),
    listApprovalRules(),
    getTicketSlaSettings(),
    getHrCompensationPolicySettings(),
    getEnabledModules(),
  ]);

  return {
    assetLoanPolicy,
    assetCategories: categories,
    approvalRules: rules,
    ticketSlaHours,
    hrCompensationPolicy,
    enabledModules,
  };
}
