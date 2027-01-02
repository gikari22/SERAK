"use server";

import { revalidatePath } from "next/cache";
import { DEMO_SIMULATED_ACTION_MESSAGE, isDemoMode } from "@/shared/lib/demo";
import { AppError, ValidationError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  runApprovalEscalationSweep,
  type ApprovalEscalationSweepResult,
} from "@/features/approvals/escalation";
import {
  approvalRulesFormSchema,
  assetCategoryOverrideSchema,
  assetLoanPolicySchema,
  hrCompensationPolicySchema,
  ticketSlaHoursSchema,
} from "@/features/settings/schemas";
import {
  updateApprovalEscalationRules,
  updateGlobalAssetLoanPolicy,
  updateHrCompensationPolicySettings,
  updateTicketSlaSettings,
  upsertAssetCategoryOverride,
} from "@/features/settings/service";
import type {
  ApprovalRequestType,
  SettingsActionState,
} from "@/features/settings/types";

function toErrorState(error: unknown, fallback: string): SettingsActionState {
  if (error instanceof AppError) {
    return { error: error.message };
  }
  const pgCode =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  if (pgCode === "23505") {
    return { error: "Nama kategori aset sudah terdaftar." };
  }
  console.error(fallback, error);
  return { error: fallback };
}

function demoSimulatedSettingsSuccess(): SettingsActionState {
  return {
    ok: true,
    message: DEMO_SIMULATED_ACTION_MESSAGE,
    success: DEMO_SIMULATED_ACTION_MESSAGE,
  };
}

export async function saveAssetPolicyAction(
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["admin"] });
    const rawPayload = {
      maxLoanDays: formData.get("maxLoanDays"),
      fineEnabled: formData.get("fineEnabled") === "on",
      defaultDailyFine: formData.get("defaultDailyFine"),
      gracePeriodDays: formData.get("gracePeriodDays"),
    };

    if (isDemoMode()) {
      const parsed = assetLoanPolicySchema.safeParse(rawPayload);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Kebijakan aset tidak valid",
        );
      }
      return demoSimulatedSettingsSuccess();
    }

    await updateGlobalAssetLoanPolicy(actor, rawPayload);
    revalidatePath("/admin/settings");
    return { success: "Kebijakan peminjaman aset global berhasil disimpan." };
  } catch (error) {
    return toErrorState(error, "Gagal menyimpan kebijakan aset.");
  }
}

export async function saveAssetCategoryOverrideAction(
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["admin"] });
    const rawId = String(formData.get("id") ?? "").trim();
    const rawMaintDept = formData.get("maintenanceDepartmentId");
    const rawPayload = {
      id: rawId || undefined,
      name: String(formData.get("name") ?? ""),
      dailyFineOverride: formData.get("dailyFineOverride"),
      maxLoanDaysOverride: formData.get("maxLoanDaysOverride"),
      gracePeriodDaysOverride: formData.get("gracePeriodDaysOverride"),
      ...(rawMaintDept !== null
        ? { maintenanceDepartmentId: String(rawMaintDept) }
        : {}),
    };

    if (isDemoMode()) {
      const parsed = assetCategoryOverrideSchema.safeParse(rawPayload);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ??
            "Override kategori aset tidak valid",
        );
      }
      return demoSimulatedSettingsSuccess();
    }

    await upsertAssetCategoryOverride(actor, rawPayload);
    revalidatePath("/admin/settings");
    revalidatePath("/assets");
    return {
      success: rawId
        ? "Override kategori aset berhasil diperbarui."
        : "Kategori aset baru berhasil ditambahkan.",
    };
  } catch (error) {
    return toErrorState(error, "Gagal menyimpan kategori aset.");
  }
}

export async function resetAssetCategoryOverrideAction(
  categoryId: string,
  categoryName: string,
): Promise<SettingsActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["admin"] });
    const rawPayload = {
      id: categoryId,
      name: categoryName,
      dailyFineOverride: "",
      maxLoanDaysOverride: "",
      gracePeriodDaysOverride: "",
    };

    if (isDemoMode()) {
      const parsed = assetCategoryOverrideSchema.safeParse(rawPayload);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ??
            "Override kategori aset tidak valid",
        );
      }
      return demoSimulatedSettingsSuccess();
    }

    await upsertAssetCategoryOverride(actor, rawPayload);
    revalidatePath("/admin/settings");
    return {
      success: `Kategori "${categoryName}" dikembalikan ke default global.`,
    };
  } catch (error) {
    return toErrorState(error, "Gagal mereset override kategori.");
  }
}

export async function saveApprovalRulesAction(
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["admin", "hr_ga"] });
    const types: ApprovalRequestType[] = [
      "permit",
      "overtime",
      "attendance_fix",
      "leave",
    ];
    const rules = types.map((requestType) => {
      const escalateHoursRaw = Number(
        formData.get(`escalateHours_${requestType}`) ?? 0,
      );
      const escalateAfterMinutes = Math.round(escalateHoursRaw * 60);
      return {
        requestType,
        warningAfterMinutes: Math.round(
          Number(formData.get(`warningHours_${requestType}`) ?? 0) * 60,
        ),
        escalateAfterMinutes,
        escalationHours: Math.max(
          1,
          Math.min(720, Math.round(escalateHoursRaw)),
        ),
        isActive: formData.get(`isActive_${requestType}`) === "on",
      };
    });

    if (isDemoMode()) {
      const parsed = approvalRulesFormSchema.safeParse({ rules });
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Aturan eskalasi tidak valid",
        );
      }
      return demoSimulatedSettingsSuccess();
    }

    await updateApprovalEscalationRules(actor, { rules });
    revalidatePath("/admin/settings");
    return {
      success: "Aturan peringatan & eskalasi approval berhasil disimpan.",
    };
  } catch (error) {
    return toErrorState(error, "Gagal menyimpan aturan eskalasi.");
  }
}

export async function triggerApprovalEscalationSweepAction(): Promise<
  | {
      ok: true;
      message: string;
      data: ApprovalEscalationSweepResult;
    }
  | { ok: false; error: string }
> {
  try {
    const actor = await requireActiveEmployee({ roles: ["admin"] });

    const result = await runApprovalEscalationSweep(new Date(), {
      dryRun: false,
      actorEmployeeId: actor.id,
      actorRole: actor.role,
    });

    if (!isDemoMode()) {
      revalidatePath("/approvals");
      revalidatePath("/admin/settings");
      revalidatePath("/requests");
    }

    const message =
      result.escalatedCount > 0
        ? `${isDemoMode() ? "[Mode Demo] " : ""}Sweep selesai: ${result.escalatedCount} dari ${result.scannedCount} antrean pending melewati SLA berhasil dieskalasi ke HR.`
        : `${isDemoMode() ? "[Mode Demo] " : ""}Sweep selesai: ${result.scannedCount} antrean dipindai, tidak ada pengajuan baru yang melewati SLA.`;

    return {
      ok: true,
      message,
      data: result,
    };
  } catch (error) {
    if (error instanceof AppError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Gagal menjalankan sweep eskalasi approval.",
    };
  }
}

export async function saveTicketSlaAction(
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["admin"] });
    const rawPayload = {
      urgent: formData.get("urgent"),
      high: formData.get("high"),
      medium: formData.get("medium"),
      low: formData.get("low"),
    };

    if (isDemoMode()) {
      const parsed = ticketSlaHoursSchema.safeParse(rawPayload);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Pengaturan SLA tiket tidak valid",
        );
      }
      return demoSimulatedSettingsSuccess();
    }

    await updateTicketSlaSettings(actor, rawPayload);
    revalidatePath("/admin/settings");
    return { success: "Target SLA tiket antar divisi berhasil disimpan." };
  } catch (error) {
    return toErrorState(error, "Gagal menyimpan SLA tiket.");
  }
}

export async function saveHrCompensationPolicyAction(
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["admin"] });
    const rawPayload = {
      payrollCutoffDay: formData.get("payrollCutoffDay"),
      harianLepasOvertimeRate: formData.get("harianLepasOvertimeRate"),
      pkwtOvertimeRate: formData.get("pkwtOvertimeRate"),
      pkwttOvertimeRate: formData.get("pkwttOvertimeRate"),
    };

    if (isDemoMode()) {
      const parsed = hrCompensationPolicySchema.safeParse(rawPayload);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ??
            "Pengaturan kebijakan HR & tutup buku tidak valid",
        );
      }
      return demoSimulatedSettingsSuccess();
    }

    await updateHrCompensationPolicySettings(actor, rawPayload);
    revalidatePath("/admin/settings");
    revalidatePath("/requests");
    return {
      success: "Kebijakan HR & tanggal tutup buku bulanan berhasil disimpan.",
    };
  } catch (error) {
    return toErrorState(
      error,
      "Gagal menyimpan kebijakan HR & tutup buku.",
    );
  }
}
