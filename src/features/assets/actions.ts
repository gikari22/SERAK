"use server";

import { revalidatePath } from "next/cache";
import {
  borrowAsset,
  createAsset,
  returnAsset,
  updateAsset,
} from "@/features/assets/service";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";

export type AssetActionResult =
  | { ok: true; message: string }
  | { ok: false; error: string };

function toErrorResult(err: unknown): AssetActionResult {
  if (err instanceof ValidationError || err instanceof ForbiddenError) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: "Terjadi kesalahan sistem, coba lagi." };
}

export async function createAssetAction(
  input: unknown,
): Promise<AssetActionResult> {
  try {
    const actor = await requireActiveEmployee();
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
    const updated = await updateAsset(actor, input);
    revalidatePath("/assets");
    return {
      ok: true,
      message: `Data aset ${updated.code} berhasil diperbarui.`,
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