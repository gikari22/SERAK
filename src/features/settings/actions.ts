"use server";

import { revalidatePath } from "next/cache";
import { AppError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  updateApprovalEscalationRules,
  updateGlobalAssetLoanPolicy,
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

export async function saveAssetPolicyAction(
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["admin"] });
    await updateGlobalAssetLoanPolicy(actor, {
      maxLoanDays: formData.get("maxLoanDays"),
      fineEnabled: formData.get("fineEnabled") === "on",
      defaultDailyFine: formData.get("defaultDailyFine"),
      gracePeriodDays: formData.get("gracePeriodDays"),
    });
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
    await upsertAssetCategoryOverride(actor, {
      id: rawId || undefined,
      name: String(formData.get("name") ?? ""),
      dailyFineOverride: formData.get("dailyFineOverride"),
      maxLoanDaysOverride: formData.get("maxLoanDaysOverride"),
      gracePeriodDaysOverride: formData.get("gracePeriodDaysOverride"),
    });
    revalidatePath("/admin/settings");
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
    await upsertAssetCategoryOverride(actor, {
      id: categoryId,
      name: categoryName,
      dailyFineOverride: "",
      maxLoanDaysOverride: "",
      gracePeriodDaysOverride: "",
    });
    revalidatePath("/admin/settings");
    return { success: `Kategori "${categoryName}" dikembalikan ke default global.` };
  } catch (error) {
    return toErrorState(error, "Gagal mereset override kategori.");
  }
}

export async function saveApprovalRulesAction(
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["admin"] });
    const types: ApprovalRequestType[] = [
      "permit",
      "overtime",
      "attendance_fix",
      "leave",
    ];
    const rules = types.map((requestType) => ({
      requestType,
      warningAfterMinutes: Math.round(
        Number(formData.get(`warningHours_${requestType}`) ?? 0) * 60,
      ),
      escalateAfterMinutes: Math.round(
        Number(formData.get(`escalateHours_${requestType}`) ?? 0) * 60,
      ),
      isActive: formData.get(`isActive_${requestType}`) === "on",
    }));

    await updateApprovalEscalationRules(actor, { rules });
    revalidatePath("/admin/settings");
    return { success: "Aturan peringatan & eskalasi approval berhasil disimpan." };
  } catch (error) {
    return toErrorState(error, "Gagal menyimpan aturan eskalasi.");
  }
}

export async function saveTicketSlaAction(
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["admin"] });
    await updateTicketSlaSettings(actor, {
      urgent: formData.get("urgent"),
      high: formData.get("high"),
      medium: formData.get("medium"),
      low: formData.get("low"),
    });
    revalidatePath("/admin/settings");
    return { success: "Target SLA tiket antar divisi berhasil disimpan." };
  } catch (error) {
    return toErrorState(error, "Gagal menyimpan SLA tiket.");
  }
}
