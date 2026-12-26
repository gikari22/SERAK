"use server";

import { revalidatePath } from "next/cache";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import type {
  CancelHrRequestInput,
  CreateHrRequestInput,
  SubmitDraftHrRequestInput,
} from "@/features/requests/schemas";
import {
  cancelHrRequest,
  createHrRequest,
  submitDraftHrRequest,
} from "@/features/requests/service";

export type HrRequestActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export async function createHrRequestAction(
  input: CreateHrRequestInput,
): Promise<HrRequestActionResult<{ id: string; requestNo: string; status: string }>> {
  try {
    const actor = await requireActiveEmployee();
    const created = await createHrRequest(actor, input);
    revalidatePath("/requests");
    revalidatePath("/approvals");
    return { ok: true, data: created };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal membuat pengajuan HR."),
    };
  }
}

export async function submitDraftHrRequestAction(
  input: SubmitDraftHrRequestInput,
): Promise<HrRequestActionResult<{ id: string; requestNo: string; status: string }>> {
  try {
    const actor = await requireActiveEmployee();
    const updated = await submitDraftHrRequest(actor, input);
    revalidatePath("/requests");
    revalidatePath("/approvals");
    return { ok: true, data: updated };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal mengirim draft pengajuan."),
    };
  }
}

export async function cancelHrRequestAction(
  input: CancelHrRequestInput,
): Promise<HrRequestActionResult<{ id: string; requestNo: string; status: string }>> {
  try {
    const actor = await requireActiveEmployee();
    const updated = await cancelHrRequest(actor, input);
    revalidatePath("/requests");
    revalidatePath("/approvals");
    return { ok: true, data: updated };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal membatalkan pengajuan."),
    };
  }
}