"use server";

import { revalidatePath } from "next/cache";
import {
  assignInventoryAssetSchema,
  borrowAssetSchema,
  createAssetSchema,
  returnAssetSchema,
  updateAssetSchema,
} from "@/features/assets/schemas";
import {
  assertAssetBorrowable,
  assignInventoryAsset,
  borrowAsset,
  createAsset,
  returnAsset,
  updateAsset,
} from "@/features/assets/service";
import { resolveEffectiveAssetLoanPolicy } from "@/features/settings/service";
import { DEFAULT_ASSET_LOAN_POLICY } from "@/shared/constants/defaults";
import {
  DEMO_ASSET_CATEGORIES,
  DEMO_ASSET_LOANS,
  DEMO_ASSETS,
  DEMO_SIMULATED_ACTION_MESSAGE,
  isDemoMode,
} from "@/shared/lib/demo";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import {
  requireActiveEmployee,
  type ActiveEmployeeSession,
} from "@/shared/lib/rbac";

export type AssetActionResult =
  | { ok: true; message: string }
  | { ok: false; error: string };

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
    revalidatePath("/hr/employees");
    return {
      ok: true,
      message: `Data aset ${updated.code} berhasil diperbarui.`,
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
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `Pengembalian ${loan.loanNo} berhasil dikonfirmasi.`,
    };
  } catch (err) {
    return toErrorResult(err);
  }
}
