"use server";

import { revalidatePath } from "next/cache";
import {
  assignInventoryAssetSchema,
  borrowAssetSchema,
  createAssetSchema,
  reportAssetMaintenanceSchema,
  returnAssetSchema,
  updateAssetSchema,
} from "@/features/assets/schemas";
import {
  assertAssetBorrowable,
  assertCanReportAssetMaintenance,
  assignInventoryAsset,
  borrowAsset,
  createAsset,
  reportAssetMaintenance,
  resolveMaintenanceDepartmentId,
  returnAsset,
  updateAsset,
} from "@/features/assets/service";
import type { MaintenanceTicketOutcome } from "@/features/assets/types";
import { resolveEffectiveAssetLoanPolicy } from "@/features/settings/service";
import { DEFAULT_ASSET_LOAN_POLICY } from "@/shared/constants/defaults";
import {
  DEMO_ASSET_CATEGORIES,
  DEMO_ASSET_LOANS,
  DEMO_ASSETS,
  DEMO_DEPARTMENTS,
  DEMO_SIMULATED_ACTION_MESSAGE,
  DEMO_TICKETS,
  isDemoMode,
} from "@/shared/lib/demo";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import { requireModuleEnabled } from "@/features/feature-flags/guard";
import {
  requireActiveEmployee,
  type ActiveEmployeeSession,
} from "@/shared/lib/rbac";

export type AssetActionResult =
  | {
      ok: true;
      message: string;
      maintenanceTicket?: MaintenanceTicketOutcome | null;
    }
  | { ok: false; error: string };

function formatMaintenanceSuffix(
  outcome: MaintenanceTicketOutcome | null | undefined,
): string {
  if (!outcome) {
    return "";
  }
  if (outcome.status === "created" && outcome.ticketNo) {
    return ` Tiket perbaikan ${outcome.ticketNo} otomatis dikirim ke divisi ${outcome.targetDepartmentName ?? "Maintenance"}.`;
  }
  if (outcome.status === "reused" && outcome.existingTicketNumber) {
    return ` Sudah ada tiket aktif ${outcome.existingTicketNumber} untuk aset ini (tidak diduplikasi).`;
  }
  if (outcome.status === "unconfigured") {
    return " Divisi maintenance belum dikonfigurasi pada aset maupun kategorinya, sehingga tiket otomatis tidak dibuat.";
  }
  return "";
}

function simulateDemoMaintenanceTicket(assetId: string): MaintenanceTicketOutcome {
  const activeDemoTicket = DEMO_TICKETS.find(
    (t) =>
      t.linkedAssetId === assetId &&
      (t.status === "open" ||
        t.status === "in_progress" ||
        t.status === "waiting"),
  );
  if (activeDemoTicket) {
    return {
      status: "reused",
      ticketId: activeDemoTicket.id,
      ticketNo: activeDemoTicket.ticketNo,
      existingTicketNumber: activeDemoTicket.ticketNo,
      reused: true,
      targetDepartmentId: activeDemoTicket.targetDepartmentId,
      targetDepartmentName: activeDemoTicket.targetDepartmentName,
    };
  }

  const asset = DEMO_ASSETS.find((a) => a.id === assetId);
  const category = asset
    ? DEMO_ASSET_CATEGORIES.find((c) => c.id === asset.categoryId)
    : null;
  const targetDeptId = asset
    ? resolveMaintenanceDepartmentId(asset, category)
    : null;
  if (!targetDeptId) {
    return {
      status: "unconfigured",
      ticketId: null,
      ticketNo: null,
      existingTicketNumber: null,
      reused: false,
      targetDepartmentId: null,
      targetDepartmentName: null,
    };
  }

  const targetDept = DEMO_DEPARTMENTS.find((d) => d.id === targetDeptId);
  const simulatedNo = `TKT/${new Date().getFullYear()}/${String(DEMO_TICKETS.length + 1).padStart(4, "0")}`;
  return {
    status: "created",
    ticketId: "00000000-0000-4000-8000-000000009908",
    ticketNo: simulatedNo,
    existingTicketNumber: null,
    reused: false,
    targetDepartmentId: targetDeptId,
    targetDepartmentName: targetDept?.name ?? null,
  };
}

function toErrorResult(err: unknown): AssetActionResult {
  if (err instanceof ValidationError || err instanceof ForbiddenError) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: "Terjadi kesalahan sistem, coba lagi." };
}

function assertDemoAssetManager(actor: ActiveEmployeeSession): void {
  if (actor.role !== "admin" && actor.role !== "hr_ga") {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Hanya Admin IT atau HR/GA yang dapat mengelola master aset",
    );
  }
}

function diffIsoCalendarDays(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  return Math.floor(
    (Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000,
  );
}

export async function createAssetAction(
  input: unknown,
): Promise<AssetActionResult> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("assets");
    if (isDemoMode()) {
      assertDemoAssetManager(actor);
      const parsed = createAssetSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data aset tidak valid",
        );
      }
      return { ok: true, message: DEMO_SIMULATED_ACTION_MESSAGE };
    }

    const created = await createAsset(actor, input);
    revalidatePath("/assets");
    return {
      ok: true,
      message: `Aset baru ${created.code} berhasil ditambahkan ke katalog.`,
    };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function updateAssetAction(
  input: unknown,
): Promise<AssetActionResult> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("assets");
    if (isDemoMode()) {
      assertDemoAssetManager(actor);
      const parsed = updateAssetSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data pembaruan aset tidak valid",
        );
      }
      const existing = DEMO_ASSETS.find((item) => item.id === parsed.data.id);
      if (existing?.status === "dipinjam" && parsed.data.status) {
        throw new ValidationError(
          "Status aset yang sedang dipinjam hanya bisa berubah lewat proses pengembalian",
        );
      }
      return { ok: true, message: DEMO_SIMULATED_ACTION_MESSAGE };
    }

    const updated = await updateAsset(actor, input);
    revalidatePath("/assets");
    revalidatePath("/tickets");
    revalidatePath("/hr/employees");
    return {
      ok: true,
      message: `Data aset ${updated.code} berhasil diperbarui.${formatMaintenanceSuffix(updated.maintenanceTicket)}`,
      maintenanceTicket: updated.maintenanceTicket,
    };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function assignInventoryAssetAction(
  input: unknown,
): Promise<AssetActionResult> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("assets");
    if (isDemoMode()) {
      assertDemoAssetManager(actor);
      const parsed = assignInventoryAssetSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ??
            "Data serah terima inventaris tidak valid",
        );
      }
      const existing = DEMO_ASSETS.find(
        (item) => item.id === parsed.data.assetId,
      );
      if (existing && existing.allocationMode !== "inventaris") {
        throw new ValidationError(
          "Serah terima PIC hanya berlaku untuk aset bermode Inventaris Permanen",
        );
      }
      return { ok: true, message: DEMO_SIMULATED_ACTION_MESSAGE };
    }

    const updated = await assignInventoryAsset(actor, input);
    revalidatePath("/assets");
    revalidatePath("/hr/employees");
    return {
      ok: true,
      message: `Penugasan inventaris ${updated.code} berhasil diperbarui.`,
    };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function borrowAssetAction(
  input: unknown,
): Promise<AssetActionResult> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("assets");
    if (isDemoMode()) {
      const parsed = borrowAssetSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data peminjaman tidak valid",
        );
      }
      const asset = DEMO_ASSETS.find((a) => a.id === parsed.data.assetId);
      if (asset) {
        assertAssetBorrowable(asset);
      }
      const category = asset
        ? DEMO_ASSET_CATEGORIES.find((c) => c.id === asset.categoryId)
        : null;
      const effectivePolicy = resolveEffectiveAssetLoanPolicy(
        DEFAULT_ASSET_LOAN_POLICY,
        category,
      );
      if (
        diffIsoCalendarDays(parsed.data.dateBorrow, parsed.data.dateDue) >
        effectivePolicy.maxLoanDays
      ) {
        throw new ValidationError(
          `Durasi pinjam maksimal untuk aset ini adalah ${effectivePolicy.maxLoanDays} hari`,
        );
      }
      return { ok: true, message: DEMO_SIMULATED_ACTION_MESSAGE };
    }

    const loan = await borrowAsset(actor, input);
    revalidatePath("/assets");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `Peminjaman ${loan.loanNo} berhasil dicatat.`,
    };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function returnAssetAction(
  input: unknown,
): Promise<AssetActionResult> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("assets");
    if (isDemoMode()) {
      const parsed = returnAssetSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data pengembalian tidak valid",
        );
      }
      const existingLoan = DEMO_ASSET_LOANS.find(
        (loan) => loan.id === parsed.data.loanId,
      );
      if (
        existingLoan &&
        existingLoan.employeeId !== actor.id &&
        actor.role !== "hr_ga" &&
        actor.role !== "admin"
      ) {
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda tidak memiliki akses untuk mengembalikan pinjaman ini",
        );
      }
      return { ok: true, message: DEMO_SIMULATED_ACTION_MESSAGE };
    }

    const loan = await returnAsset(actor, input);
    revalidatePath("/assets");
    revalidatePath("/tickets");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `Pengembalian ${loan.loanNo} berhasil dikonfirmasi.${formatMaintenanceSuffix(loan.maintenanceTicket)}`,
      maintenanceTicket: loan.maintenanceTicket,
    };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function reportAssetMaintenanceAction(
  input: unknown,
): Promise<AssetActionResult> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("assets");
    if (isDemoMode()) {
      const parsed = reportAssetMaintenanceSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ??
            "Laporan kerusakan aset tidak valid",
        );
      }
      const asset = DEMO_ASSETS.find((item) => item.id === parsed.data.assetId);
      if (!asset) {
        throw new ValidationError("Aset tidak ditemukan");
      }
      assertCanReportAssetMaintenance(actor, asset);
      const outcome = simulateDemoMaintenanceTicket(asset.id);
      return {
        ok: true,
        message: `${DEMO_SIMULATED_ACTION_MESSAGE}${formatMaintenanceSuffix(outcome)}`,
        maintenanceTicket: outcome,
      };
    }

    const result = await reportAssetMaintenance(actor, input);
    revalidatePath("/assets");
    revalidatePath("/tickets");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `Laporan kerusakan aset ${result.asset.code} dicatat.${formatMaintenanceSuffix(result.maintenanceTicket)}`,
      maintenanceTicket: result.maintenanceTicket,
    };
  } catch (err) {
    return toErrorResult(err);
  }
}
