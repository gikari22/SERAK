"use server";

import { revalidatePath } from "next/cache";
import {
  DEMO_HR_REQUESTS,
  DEMO_SIMULATED_ACTION_MESSAGE,
  isDemoMode,
} from "@/shared/lib/demo";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { requireModuleEnabled } from "@/features/feature-flags/guard";
import {
  cancelHrRequestSchema,
  createHrRequestSchema,
  submitDraftHrRequestSchema,
  type CancelHrRequestInput,
  type CreateHrRequestInput,
  type SubmitDraftHrRequestInput,
} from "@/features/requests/schemas";
import {
  cancelHrRequest,
  createHrRequest,
  submitDraftHrRequest,
} from "@/features/requests/service";
import type { RequestType } from "@/features/requests/types";

export type HrRequestActionResult<T = unknown> =
  | { ok: true; message?: string; data: T }
  | { ok: false; error: string };

const DEMO_DOC_PREFIX: Record<RequestType, string> = {
  leave: "CUTI",
  permit: "IZIN",
  overtime: "SPL",
  attendance_fix: "ABS",
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export async function createHrRequestAction(
  input: CreateHrRequestInput,
): Promise<
  HrRequestActionResult<{ id: string; requestNo: string; status: string }>
> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("hr_requests");
    if (isDemoMode()) {
      const parsed = createHrRequestSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data pengajuan HR tidak valid.",
        );
      }

      const prefix = DEMO_DOC_PREFIX[parsed.data.payload.kind];
      const nextStatus = parsed.data.saveAsDraft
        ? "draft"
        : actor.managerId
          ? "waiting_lead"
          : "pending_hr";

      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: {
          id: "00000000-0000-4000-8000-000000009901",
          requestNo: `${prefix}/2026/DEMO`,
          status: nextStatus,
        },
      };
    }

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
): Promise<
  HrRequestActionResult<{ id: string; requestNo: string; status: string }>
> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("hr_requests");
    if (isDemoMode()) {
      const parsed = submitDraftHrRequestSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "ID pengajuan tidak valid.",
        );
      }

      const matched = DEMO_HR_REQUESTS.find(
        (req) => req.id === parsed.data.requestId,
      );
      if (matched && matched.requesterId !== actor.id) {
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda hanya dapat mengirim pengajuan milik sendiri.",
        );
      }

      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: {
          id: parsed.data.requestId,
          requestNo: matched?.requestNo ?? "IZIN/2026/DEMO",
          status: actor.managerId ? "waiting_lead" : "pending_hr",
        },
      };
    }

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
): Promise<
  HrRequestActionResult<{ id: string; requestNo: string; status: string }>
> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("hr_requests");
    if (isDemoMode()) {
      const parsed = cancelHrRequestSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data pembatalan tidak valid.",
        );
      }

      const matched = DEMO_HR_REQUESTS.find(
        (req) => req.id === parsed.data.requestId,
      );
      const isHrOrAdmin = actor.role === "hr_ga" || actor.role === "admin";
      if (matched && matched.requesterId !== actor.id && !isHrOrAdmin) {
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda tidak memiliki izin untuk membatalkan pengajuan ini.",
        );
      }

      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: {
          id: parsed.data.requestId,
          requestNo: matched?.requestNo ?? "IZIN/2026/DEMO",
          status: "cancelled",
        },
      };
    }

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
