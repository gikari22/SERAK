"use server";

import { revalidatePath } from "next/cache";
import { AppError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  changeEmployeeLifecycleStatus,
  commitMasterCsvImport,
  createEmployee,
  previewMasterCsvImport,
  reactivateOrRehireEmployee,
  resetEmployeePassword,
  updateEmployee,
} from "@/features/employees/service";
import type {
  CsvPreviewResult,
  EmployeeActionState,
} from "@/features/employees/types";

function mapActionError(error: unknown, fallback: string): EmployeeActionState {
  if (error instanceof AppError) {
    return { error: error.message };
  }
  const pgCode =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  if (pgCode === "23505") {
    return { error: "NIK, email, atau kode ERP sudah terdaftar." };
  }
  console.error(fallback, error);
  return { error: fallback };
}

export async function createEmployeeAction(
  _prevState: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    await createEmployee(actor, {
      nik: formData.get("nik"),
      erpEmployeeId: formData.get("erpEmployeeId"),
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      phone: formData.get("phone"),
      departmentId: formData.get("departmentId"),
      managerId: formData.get("managerId"),
      role: formData.get("role"),
      jobTitle: formData.get("jobTitle"),
      currentJoinDate: formData.get("currentJoinDate"),
      initialPassword: formData.get("initialPassword"),
    });
    revalidatePath("/hr/employees");
    return { success: "Karyawan baru berhasil ditambahkan." };
  } catch (error) {
    return mapActionError(error, "Gagal menambah karyawan baru.");
  }
}

export async function updateEmployeeAction(
  employeeId: string,
  _prevState: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    await updateEmployee(actor, employeeId, {
      erpEmployeeId: formData.get("erpEmployeeId"),
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      phone: formData.get("phone"),
      departmentId: formData.get("departmentId"),
      managerId: formData.get("managerId"),
      role: formData.get("role"),
      hrNotes: formData.get("hrNotes"),
    });
    revalidatePath("/hr/employees");
    revalidatePath(`/hr/employees/${employeeId}`);
    return { success: "Data karyawan berhasil diperbarui." };
  } catch (error) {
    return mapActionError(error, "Gagal memperbarui data karyawan.");
  }
}

export async function resetEmployeePasswordAction(
  employeeId: string,
  _prevState: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    await resetEmployeePassword(actor, employeeId, {
      newTemporaryPassword: formData.get("newTemporaryPassword"),
    });
    revalidatePath(`/hr/employees/${employeeId}`);
    return {
      success:
        "Password sementara direset. Semua sesi aktif dicabut dan user wajib ganti password saat login.",
    };
  } catch (error) {
    return mapActionError(error, "Gagal mereset password karyawan.");
  }
}

export async function changeEmployeeStatusAction(
  employeeId: string,
  _prevState: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    await changeEmployeeLifecycleStatus(actor, employeeId, {
      targetStatus: formData.get("targetStatus"),
      exitDate: String(formData.get("exitDate") ?? "").trim() || null,
      exitReason: formData.get("exitReason"),
      rehireEligible: String(formData.get("rehireEligible") ?? "").trim() || null,
      hrNotes: formData.get("hrNotes"),
      autoCancelPendingRequests:
        formData.get("autoCancelPendingRequests") === "on",
      reassignToEmployeeId: formData.get("reassignToEmployeeId"),
    });
    revalidatePath("/hr/employees");
    revalidatePath(`/hr/employees/${employeeId}`);
    return {
      success: "Status karyawan diperbarui dan seluruh sesi aktif dicabut.",
    };
  } catch (error) {
    return mapActionError(error, "Gagal memproses perubahan status karyawan.");
  }
}

export async function reactivateOrRehireAction(
  employeeId: string,
  _prevState: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    const tempPassword = String(formData.get("newTemporaryPassword") ?? "").trim();
    await reactivateOrRehireEmployee(actor, employeeId, {
      departmentId: formData.get("departmentId"),
      jobTitle: formData.get("jobTitle"),
      joinDate: formData.get("joinDate"),
      newTemporaryPassword: tempPassword || undefined,
      overrideNotEligibleNote: formData.get("overrideNotEligibleNote"),
    });
    revalidatePath("/hr/employees");
    revalidatePath(`/hr/employees/${employeeId}`);
    return {
      success: "Akun karyawan berhasil diaktifkan kembali.",
    };
  } catch (error) {
    return mapActionError(error, "Gagal mengaktifkan kembali akun karyawan.");
  }
}

export async function previewCsvImportAction(
  kind: "departments" | "employees",
  csvText: string,
): Promise<{ ok: true; preview: CsvPreviewResult } | { ok: false; error: string }> {
  try {
    await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    const preview = await previewMasterCsvImport(kind, csvText);
    return { ok: true, preview };
  } catch (error) {
    const msg =
      error instanceof AppError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Gagal membaca file CSV.";
    return { ok: false, error: msg };
  }
}

export async function commitCsvImportAction(
  kind: "departments" | "employees",
  csvText: string,
): Promise<EmployeeActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    const result = await commitMasterCsvImport(actor, kind, csvText);
    revalidatePath("/hr/employees");
    return {
      success: `Berhasil mengimpor ${result.imported} baris ${
        kind === "departments" ? "departemen" : "karyawan"
      }.`,
    };
  } catch (error) {
    return mapActionError(error, "Gagal mengimpor CSV master.");
  }
}
