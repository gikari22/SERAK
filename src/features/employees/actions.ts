"use server";

import { revalidatePath } from "next/cache";
import {
  DEMO_EMPLOYEES,
  DEMO_SIMULATED_ACTION_MESSAGE,
  isDemoMode,
} from "@/shared/lib/demo";
import { AppError, ValidationError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  createEmployeeSchema,
  offboardingSchema,
  rehireSchema,
  resetPasswordSchema,
  updateEmployeeSchema,
} from "@/features/employees/schemas";
import {
  assertCanManageEmployeeRole,
  assertNotSelfLockout,
  changeEmployeeLifecycleStatus,
  commitMasterCsvImport,
  createEmployee,
  previewMasterCsvImport,
  reactivateOrRehireEmployee,
  resetEmployeePassword,
  updateEmployee,
  validateRehireEligibility,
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

function demoSimulatedEmployeeSuccess(): EmployeeActionState {
  return {
    ok: true,
    message: DEMO_SIMULATED_ACTION_MESSAGE,
    success: DEMO_SIMULATED_ACTION_MESSAGE,
  };
}

function getOptionalFormString(
  formData: FormData,
  key: string,
): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

export async function createEmployeeAction(
  _prevState: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    if (isDemoMode()) {
      const parsed = createEmployeeSchema.safeParse({
        nik: getOptionalFormString(formData, "nik"),
        erpEmployeeId: getOptionalFormString(formData, "erpEmployeeId"),
        fullName: getOptionalFormString(formData, "fullName"),
        email: getOptionalFormString(formData, "email"),
        phone: getOptionalFormString(formData, "phone"),
        departmentId: getOptionalFormString(formData, "departmentId"),
        managerId: getOptionalFormString(formData, "managerId"),
        role: getOptionalFormString(formData, "role"),
        contractType: getOptionalFormString(formData, "contractType"),
        jobTitle: getOptionalFormString(formData, "jobTitle"),
        currentJoinDate: getOptionalFormString(formData, "currentJoinDate"),
        initialPassword: getOptionalFormString(formData, "initialPassword"),
      });
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data karyawan tidak valid",
        );
      }
      assertCanManageEmployeeRole(actor, parsed.data.role);
      return demoSimulatedEmployeeSuccess();
    }

    await createEmployee(actor, {
      nik: formData.get("nik"),
      erpEmployeeId: formData.get("erpEmployeeId"),
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      phone: formData.get("phone"),
      departmentId: formData.get("departmentId"),
      managerId: formData.get("managerId"),
      role: formData.get("role"),
      contractType: getOptionalFormString(formData, "contractType"),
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
    if (isDemoMode()) {
      const parsed = updateEmployeeSchema.safeParse({
        erpEmployeeId: getOptionalFormString(formData, "erpEmployeeId"),
        fullName: getOptionalFormString(formData, "fullName"),
        email: getOptionalFormString(formData, "email"),
        phone: getOptionalFormString(formData, "phone"),
        departmentId: getOptionalFormString(formData, "departmentId"),
        managerId: getOptionalFormString(formData, "managerId"),
        role: getOptionalFormString(formData, "role"),
        contractType: getOptionalFormString(formData, "contractType"),
        hrNotes: getOptionalFormString(formData, "hrNotes"),
      });
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ??
            "Data perubahan karyawan tidak valid",
        );
      }
      if (parsed.data.managerId === employeeId) {
        throw new ValidationError(
          "Karyawan tidak boleh menjadi atasannya sendiri",
        );
      }
      const existing = DEMO_EMPLOYEES.find((e) => e.id === employeeId);
      assertCanManageEmployeeRole(actor, parsed.data.role, existing?.role);
      return demoSimulatedEmployeeSuccess();
    }

    await updateEmployee(actor, employeeId, {
      erpEmployeeId: formData.get("erpEmployeeId"),
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      phone: formData.get("phone"),
      departmentId: formData.get("departmentId"),
      managerId: formData.get("managerId"),
      role: formData.get("role"),
      contractType: getOptionalFormString(formData, "contractType"),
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
    const rawPayload = {
      newTemporaryPassword: formData.get("newTemporaryPassword"),
    };

    if (isDemoMode()) {
      const parsed = resetPasswordSchema.safeParse(rawPayload);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Password sementara tidak valid",
        );
      }
      const existing = DEMO_EMPLOYEES.find((e) => e.id === employeeId);
      if (existing) {
        assertCanManageEmployeeRole(actor, existing.role, existing.role);
      }
      return demoSimulatedEmployeeSuccess();
    }

    await resetEmployeePassword(actor, employeeId, rawPayload);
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
    if (isDemoMode()) {
      assertNotSelfLockout(actor, employeeId);
      const parsed = offboardingSchema.safeParse({
        targetStatus: getOptionalFormString(formData, "targetStatus"),
        exitDate: String(formData.get("exitDate") ?? "").trim() || null,
        exitReason: getOptionalFormString(formData, "exitReason"),
        rehireEligible:
          String(formData.get("rehireEligible") ?? "").trim() || null,
        hrNotes: getOptionalFormString(formData, "hrNotes"),
        autoCancelPendingRequests:
          formData.get("autoCancelPendingRequests") === "on",
        pullPermanentInventoryToWarehouse:
          formData.get("pullPermanentInventoryToWarehouse") === "on",
        revokeActiveSubscriptionSeats:
          formData.get("revokeActiveSubscriptionSeats") === "on",
        reassignToEmployeeId: getOptionalFormString(
          formData,
          "reassignToEmployeeId",
        ),
      });
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ??
            "Data perubahan status tidak valid",
        );
      }
      const existing = DEMO_EMPLOYEES.find((e) => e.id === employeeId);
      if (existing) {
        assertCanManageEmployeeRole(actor, existing.role, existing.role);
      }
      return demoSimulatedEmployeeSuccess();
    }

    await changeEmployeeLifecycleStatus(actor, employeeId, {
      targetStatus: formData.get("targetStatus"),
      exitDate: String(formData.get("exitDate") ?? "").trim() || null,
      exitReason: formData.get("exitReason"),
      rehireEligible:
        String(formData.get("rehireEligible") ?? "").trim() || null,
      hrNotes: formData.get("hrNotes"),
      autoCancelPendingRequests:
        formData.get("autoCancelPendingRequests") === "on",
      pullPermanentInventoryToWarehouse:
        formData.get("pullPermanentInventoryToWarehouse") === "on",
      revokeActiveSubscriptionSeats:
        formData.get("revokeActiveSubscriptionSeats") === "on",
      reassignToEmployeeId: formData.get("reassignToEmployeeId"),
    });
    revalidatePath("/hr/employees");
    revalidatePath(`/hr/employees/${employeeId}`);
    revalidatePath("/assets");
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
    const tempPassword = String(
      formData.get("newTemporaryPassword") ?? "",
    ).trim();

    if (isDemoMode()) {
      const parsed = rehireSchema.safeParse({
        departmentId: getOptionalFormString(formData, "departmentId"),
        jobTitle: getOptionalFormString(formData, "jobTitle"),
        joinDate: getOptionalFormString(formData, "joinDate"),
        newTemporaryPassword: tempPassword || undefined,
        overrideNotEligibleNote: getOptionalFormString(
          formData,
          "overrideNotEligibleNote",
        ),
      });
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ??
            "Data aktivasi kembali tidak valid",
        );
      }
      const existing = DEMO_EMPLOYEES.find((e) => e.id === employeeId);
      if (existing) {
        assertCanManageEmployeeRole(actor, existing.role, existing.role);
        if (existing.status === "resigned" || existing.status === "terminated") {
          validateRehireEligibility(
            existing.rehireEligible,
            parsed.data.overrideNotEligibleNote,
          );
        }
      }
      return demoSimulatedEmployeeSuccess();
    }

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
): Promise<
  | { ok: true; message?: string; preview: CsvPreviewResult }
  | { ok: false; error: string }
> {
  try {
    await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    const preview = await previewMasterCsvImport(kind, csvText);
    if (isDemoMode()) {
      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        preview,
      };
    }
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
    if (isDemoMode()) {
      const preview = await previewMasterCsvImport(kind, csvText);
      if (preview.totalRows === 0) {
        throw new ValidationError(
          "File CSV kosong atau tidak memiliki baris data",
        );
      }
      if (preview.errors.length > 0) {
        throw new ValidationError(
          `Import dibatalkan: ditemukan ${preview.errors.length} baris bermasalah. Perbaiki dulu sesuai laporan preview.`,
        );
      }
      return demoSimulatedEmployeeSuccess();
    }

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
