"use server";

import { revalidatePath } from "next/cache";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import type {
  ApproveRequestInput,
  CreateDelegationInput,
  RejectRequestInput,
  RevokeDelegationInput,
} from "@/features/approvals/schemas";
import {
  approveHrRequest,
  createApproverDelegation,
  rejectHrRequest,
  revokeApproverDelegation,
} from "@/features/approvals/service";

export type ApprovalActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export async function approveHrRequestAction(
  input: ApproveRequestInput,
): Promise<ApprovalActionResult<{ id: string; requestNo: string; status: string }>> {
  try {
    const actor = await requireActiveEmployee({
      roles: ["lead", "hr_ga", "admin"],
    });
    const updated = await approveHrRequest(actor, input);
    if (!updated) {
      return { ok: false, error: "Gagal memperbarui status pengajuan." };
    }
    revalidatePath("/approvals");
    revalidatePath("/requests");
    return { ok: true, data: updated };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal menyetujui pengajuan."),
    };
  }
}

export async function rejectHrRequestAction(
  input: RejectRequestInput,
): Promise<ApprovalActionResult<{ id: string; requestNo: string; status: string }>> {
  try {
    const actor = await requireActiveEmployee({
      roles: ["lead", "hr_ga", "admin"],
    });
    const updated = await rejectHrRequest(actor, input);
    if (!updated) {
      return { ok: false, error: "Gagal menolak pengajuan." };
    }
    revalidatePath("/approvals");
    revalidatePath("/requests");
    return { ok: true, data: updated };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal menolak pengajuan."),
    };
  }
}

export async function createApproverDelegationAction(
  input: CreateDelegationInput,
): Promise<
  ApprovalActionResult<{
    id: string;
    delegateName: string;
    delegateNik: string;
  }>
> {
  try {
    const actor = await requireActiveEmployee({
      roles: ["lead", "hr_ga", "admin"],
    });
    const created = await createApproverDelegation(actor, input);
    revalidatePath("/approvals");
    return { ok: true, data: created };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal membuat delegasi approver."),
    };
  }
}

export async function revokeApproverDelegationAction(
  input: RevokeDelegationInput,
): Promise<ApprovalActionResult<{ id: string }>> {
  try {
    const actor = await requireActiveEmployee({
      roles: ["lead", "hr_ga", "admin"],
    });
    const revoked = await revokeApproverDelegation(actor, input);
    revalidatePath("/approvals");
    return { ok: true, data: revoked };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal mengakhiri delegasi approver."),
    };
  }
}