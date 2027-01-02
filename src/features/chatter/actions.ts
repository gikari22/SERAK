"use server";

import {
  DEMO_SIMULATED_ACTION_MESSAGE,
  isDemoMode,
} from "@/shared/lib/demo";
import { AppError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { requireModuleEnabled } from "@/features/feature-flags/guard";
import { listRecordChatter } from "@/features/chatter/queries";
import {
  getRecordChatterSchema,
  type AddRecordNoteInput,
  type GetRecordChatterInput,
} from "@/features/chatter/schemas";
import { addRecordNote } from "@/features/chatter/service";
import type {
  ChatterActionResult,
  ChatterNoteTimelineItem,
  ChatterTimelineItem,
} from "@/features/chatter/types";

function getSafeErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AppError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export async function getRecordChatterAction(
  input: GetRecordChatterInput,
): Promise<ChatterActionResult<ChatterTimelineItem[]>> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("chatter");
    const parsed = getRecordChatterSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error:
          parsed.error.issues[0]?.message ?? "Parameter chatter tidak valid.",
      };
    }

    const items = await listRecordChatter(
      actor,
      parsed.data.entityType,
      parsed.data.entityId,
    );

    return { ok: true, data: items };
  } catch (error) {
    return {
      ok: false,
      error: getSafeErrorMessage(
        error,
        "Gagal memuat riwayat aktivitas & catatan.",
      ),
    };
  }
}

export async function addRecordNoteAction(
  input: AddRecordNoteInput,
): Promise<ChatterActionResult<ChatterNoteTimelineItem>> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("chatter");
    const created = await addRecordNote(actor, input);

    return {
      ok: true,
      message: isDemoMode()
        ? DEMO_SIMULATED_ACTION_MESSAGE
        : "Catatan berhasil ditambahkan ke timeline.",
      data: created,
    };
  } catch (error) {
    return {
      ok: false,
      error: getSafeErrorMessage(
        error,
        "Gagal menyimpan catatan pada record ini.",
      ),
    };
  }
}
