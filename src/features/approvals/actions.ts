"use server";

import { revalidatePath } from "next/cache";
import {
  DEMO_APPROVER_DELEGATIONS,
  DEMO_EMPLOYEES,
  DEMO_HR_REQUESTS,
  DEMO_SIMULATED_ACTION_MESSAGE,
  isDemoMode,
} from "@/shared/lib/demo";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { requireModuleEnabled } from "@/features/feature-flags/guard";
import {
  canRoleBeDelegate,
  isDelegationActiveOnDate,
} from "@/features/approvals/helpers";
import {
  approveRequestSchema,
  createDelegationSchema,
  rejectRequestSchema,
  revokeDelegationSchema,
  type ApproveRequestInput,
  type CreateDelegationInput,
  type RejectRequestInput,
  type RevokeDelegationInput,
} from "@/features/approvals/schemas";
import {
  approveHrRequest,
  createApproverDelegation,
  rejectHrRequest,
  revokeApproverDelegation,
} from "@/features/approvals/service";

export type ApprovalActionResult<T = unknown> =
  | { ok: true; message?: string; data: T }
  | { ok: false; error: string };

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export async function approveHrRequestAction(
  input: ApproveRequestInput,
): Promise<
  ApprovalActionResult<{ id: string; requestNo: string; status: string }>
> {
  try {
    const actor = await requireActiveEmployee({
      roles: ["lead", "hr_ga", "admin"],
    });
    await requireModuleEnabled("approvals");

    if (isDemoMode()) {
      const parsed = approveRequestSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data persetujuan tidak valid.",
        );
      }

      const existing = DEMO_HR_REQUESTS.find(
        (r) => r.id === parsed.data.requestId,
      );
      const isHrOrAdmin = actor.role === "hr_ga" || actor.role === "admin";
      if (existing) {
        const delegatedToActor =
          existing.currentLeadId !== null &&
          DEMO_APPROVER_DELEGATIONS.some(
            (d) =>
              d.leadId === existing.currentLeadId &&
              d.delegateId === actor.id &&
              isDelegationActiveOnDate(d),
          );
        if (
          existing.status === "waiting_lead" &&
          actor.role === "lead" &&
          existing.currentLeadId !== actor.id &&
          !delegatedToActor
        ) {
          throw new ForbiddenError(
            "FORBIDDEN",
            "Anda hanya dapat menyetujui pengajuan dari bawahan langsung atau delegasi aktif Anda.",
          );
        }
        if (existing.status === "pending_hr" && !isHrOrAdmin) {
          throw new ForbiddenError(
            "FORBIDDEN",
            "Persetujuan final tahap 2 hanya dapat dilakukan oleh HR & GA atau Admin.",
          );
        }
      }

      const nextStatus =
        existing?.status === "waiting_lead" && !isHrOrAdmin
          ? "pending_hr"
          : "approved";

      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: {
          id: parsed.data.requestId,
          requestNo: existing?.requestNo ?? "IZIN/2026/DEMO",
          status: nextStatus,
        },
      };
    }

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
): Promise<
  ApprovalActionResult<{ id: string; requestNo: string; status: string }>
> {
  try {
    const actor = await requireActiveEmployee({
      roles: ["lead", "hr_ga", "admin"],
    });
    await requireModuleEnabled("approvals");

    if (isDemoMode()) {
      const parsed = rejectRequestSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Alasan penolakan tidak valid.",
        );
      }

      const existing = DEMO_HR_REQUESTS.find(
        (r) => r.id === parsed.data.requestId,
      );
      const isHrOrAdmin = actor.role === "hr_ga" || actor.role === "admin";
      if (existing) {
        const delegatedToActor =
          existing.currentLeadId !== null &&
          DEMO_APPROVER_DELEGATIONS.some(
            (d) =>
              d.leadId === existing.currentLeadId &&
              d.delegateId === actor.id &&
              isDelegationActiveOnDate(d),
          );
        if (
          existing.status === "waiting_lead" &&
          actor.role === "lead" &&
          existing.currentLeadId !== actor.id &&
          !delegatedToActor
        ) {
          throw new ForbiddenError(
            "FORBIDDEN",
            "Anda hanya dapat menolak pengajuan dari bawahan langsung atau delegasi aktif Anda.",
          );
        }
        if (existing.status === "pending_hr" && !isHrOrAdmin) {
          throw new ForbiddenError(
            "FORBIDDEN",
            "Penolakan tahap 2 hanya dapat dilakukan oleh HR & GA atau Admin.",
          );
        }
      }

      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: {
          id: parsed.data.requestId,
          requestNo: existing?.requestNo ?? "IZIN/2026/DEMO",
          status: "rejected",
        },
      };
    }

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
    await requireModuleEnabled("approvals");

    if (isDemoMode()) {
      const parsed = createDelegationSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data delegasi tidak valid.",
        );
      }
      if (parsed.data.delegateId === actor.id) {
        throw new ValidationError(
          "Anda tidak dapat mendelegasikan persetujuan ke diri sendiri.",
        );
      }
      const delegate = DEMO_EMPLOYEES.find(
        (e) => e.id === parsed.data.delegateId && e.status === "active",
      );
      if (delegate && !canRoleBeDelegate(delegate.role)) {
        throw new ValidationError(
          "Kandidat delegasi harus memiliki role Atasan/Lead, HR/GA, atau Admin.",
        );
      }

      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: {
          id: "00000000-0000-4000-8000-000000009902",
          delegateName: delegate?.fullName ?? "Approver Pengganti",
          delegateNik: delegate?.nik ?? "SPV002",
        },
      };
    }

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
    await requireModuleEnabled("approvals");

    if (isDemoMode()) {
      const parsed = revokeDelegationSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "ID delegasi tidak valid.",
        );
      }
      const existing = DEMO_APPROVER_DELEGATIONS.find(
        (d) => d.id === parsed.data.delegationId,
      );
      const isHrOrAdmin = actor.role === "hr_ga" || actor.role === "admin";
      if (existing && existing.leadId !== actor.id && !isHrOrAdmin) {
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda tidak memiliki izin mengakhiri delegasi ini.",
        );
      }

      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: { id: parsed.data.delegationId },
      };
    }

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
