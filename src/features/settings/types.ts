import type {
  AssetLoanPolicySetting,
  HrCompensationPolicySetting,
  TicketSlaHoursSetting,
} from "@/shared/constants/defaults";
import type { EnabledModulesMap } from "@/features/feature-flags/helpers";

export type ApprovalRequestType =
  | "permit"
  | "overtime"
  | "attendance_fix"
  | "leave";

export interface AssetCategoryPolicyOverride {
  dailyFineOverride: string | number | null;
  maxLoanDaysOverride: number | null;
  gracePeriodDaysOverride: number | null;
}

export interface EffectiveAssetLoanPolicy {
  maxLoanDays: number;
  fineEnabled: boolean;
  dailyFine: number;
  gracePeriodDays: number;
}

export interface AssetCategoryRecord {
  id: string;
  name: string;
  dailyFineOverride: string | null;
  maxLoanDaysOverride: number | null;
  gracePeriodDaysOverride: number | null;
  maintenanceDepartmentId?: string | null;
  maintenanceDepartmentCode?: string | null;
  maintenanceDepartmentName?: string | null;
  updatedAt: string;
}

export interface ApprovalRuleRecord {
  id: string;
  requestType: ApprovalRequestType;
  warningAfterMinutes: number;
  escalateAfterMinutes: number;
  escalationHours: number;
  isActive: boolean;
}

export interface AdminSettingsBundle {
  assetLoanPolicy: AssetLoanPolicySetting;
  assetCategories: AssetCategoryRecord[];
  approvalRules: ApprovalRuleRecord[];
  ticketSlaHours: TicketSlaHoursSetting;
  hrCompensationPolicy: HrCompensationPolicySetting;
  enabledModules: EnabledModulesMap;
}

export interface SettingsActionState {
  ok?: boolean;
  message?: string;
  success?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export const REQUEST_TYPE_LABELS: Record<ApprovalRequestType, string> = {
  permit: "Izin",
  overtime: "Lembur (SPL)",
  attendance_fix: "Koreksi Absen",
  leave: "Cuti Tahunan",
};
