"use server";

import { revalidatePath } from "next/cache";
import {
  DEMO_SIMULATED_ACTION_MESSAGE,
  getDemoAnnouncementReadReceipts,
  isDemoMode,
  simulateDemoAcknowledgeAnnouncement,
  simulateDemoArchiveAnnouncement,
  simulateDemoCreateAnnouncement,
  simulateDemoTogglePinAnnouncement,
  simulateDemoUpdateAnnouncement,
} from "@/shared/lib/demo";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { requireModuleEnabled } from "@/features/feature-flags/guard";
import { canManageAnnouncements } from "@/features/announcements/helpers";
import { getAnnouncementReadReceipts } from "@/features/announcements/queries";
import {
  acknowledgeAnnouncementSchema,
  archiveAnnouncementSchema,
  createAnnouncementSchema,
  togglePinAnnouncementSchema,
  updateAnnouncementSchema,
  type AcknowledgeAnnouncementInput,
  type ArchiveAnnouncementInput,
  type CreateAnnouncementInput,
  type TogglePinAnnouncementInput,
  type UpdateAnnouncementInput,
} from "@/features/announcements/schemas";
import {
  acknowledgeAnnouncement,
  archiveAnnouncement,
  createAnnouncement,
  togglePinAnnouncement,
  updateAnnouncement,
} from "@/features/announcements/service";
import type { AnnouncementReadStats } from "@/features/announcements/types";

export type AnnouncementActionResult<T = unknown> =
  | { ok: true; message?: string; data: T }
  | { ok: false; error: string };

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export async function createAnnouncementAction(
  input: CreateAnnouncementInput,
): Promise<AnnouncementActionResult<{ id: string; title: string }>> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    await requireModuleEnabled("announcements");

    if (isDemoMode()) {
      const parsed = createAnnouncementSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data pengumuman tidak valid.",
        );
      }
      const created = simulateDemoCreateAnnouncement(actor, parsed.data);
      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: { id: created.id, title: created.title },
      };
    }

    const created = await createAnnouncement(actor, input);
    revalidatePath("/announcements");
    revalidatePath("/dashboard");
    revalidatePath("/", "layout");
    return {
      ok: true,
      message: "Pengumuman berhasil dipublikasikan.",
      data: { id: created.id, title: created.title },
    };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal membuat pengumuman baru."),
    };
  }
}

export async function updateAnnouncementAction(
  input: UpdateAnnouncementInput,
): Promise<AnnouncementActionResult<{ id: string; title: string }>> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    await requireModuleEnabled("announcements");

    if (isDemoMode()) {
      const parsed = updateAnnouncementSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ??
            "Data pembaruan pengumuman tidak valid.",
        );
      }
      const updated = simulateDemoUpdateAnnouncement(parsed.data);
      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: { id: updated.id, title: updated.title },
      };
    }

    const updated = await updateAnnouncement(actor, input);
    revalidatePath("/announcements");
    revalidatePath("/dashboard");
    revalidatePath("/", "layout");
    return {
      ok: true,
      message: "Perubahan pengumuman berhasil disimpan.",
      data: { id: updated.id, title: updated.title },
    };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal memperbarui pengumuman."),
    };
  }
}

export async function togglePinAnnouncementAction(
  input: TogglePinAnnouncementInput,
): Promise<AnnouncementActionResult<{ id: string; isPinned: boolean }>> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    await requireModuleEnabled("announcements");

    if (isDemoMode()) {
      const parsed = togglePinAnnouncementSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Permintaan sematkan tidak valid.",
        );
      }
      const updated = simulateDemoTogglePinAnnouncement(
        parsed.data.id,
        parsed.data.isPinned,
      );
      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: updated,
      };
    }

    const updated = await togglePinAnnouncement(actor, input);
    if (!updated) {
      return { ok: false, error: "Gagal mengubah status pin pengumuman." };
    }
    revalidatePath("/announcements");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: updated.isPinned
        ? "Pengumuman disematkan di urutan teratas."
        : "Sematan pengumuman dilepas.",
      data: updated,
    };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal mengubah status pin."),
    };
  }
}

export async function archiveAnnouncementAction(
  input: ArchiveAnnouncementInput,
): Promise<AnnouncementActionResult<{ id: string; isActive: boolean }>> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    await requireModuleEnabled("announcements");

    if (isDemoMode()) {
      const parsed = archiveAnnouncementSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Permintaan arsip tidak valid.",
        );
      }
      const updated = simulateDemoArchiveAnnouncement(
        parsed.data.id,
        parsed.data.isActive,
      );
      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: updated,
      };
    }

    const updated = await archiveAnnouncement(actor, input);
    if (!updated) {
      return { ok: false, error: "Gagal mengarsipkan pengumuman." };
    }
    revalidatePath("/announcements");
    revalidatePath("/dashboard");
    revalidatePath("/", "layout");
    return {
      ok: true,
      message: updated.isActive
        ? "Pengumuman diaktifkan kembali."
        : "Pengumuman berhasil diarsipkan (data riwayat tetap tersimpan).",
      data: updated,
    };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal mengarsipkan pengumuman."),
    };
  }
}

export async function acknowledgeAnnouncementAction(
  announcementId: string,
): Promise<
  AnnouncementActionResult<{
    announcementId: string;
    readAt: string;
    alreadyAcknowledged: boolean;
  }>
> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("announcements");
    const input: AcknowledgeAnnouncementInput = { announcementId };

    if (isDemoMode()) {
      const parsed = acknowledgeAnnouncementSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "ID pengumuman tidak valid.",
        );
      }
      const result = simulateDemoAcknowledgeAnnouncement(
        actor,
        parsed.data.announcementId,
      );
      return {
        ok: true,
        message: result.alreadyAcknowledged
          ? "Anda sudah menandai pengumuman ini telah dibaca."
          : DEMO_SIMULATED_ACTION_MESSAGE,
        data: result,
      };
    }

    const result = await acknowledgeAnnouncement(actor, input);
    revalidatePath("/announcements");
    revalidatePath("/dashboard");
    revalidatePath("/", "layout");
    return {
      ok: true,
      message: result.alreadyAcknowledged
        ? "Konfirmasi baca sudah tercatat sebelumnya."
        : "Terima kasih, konfirmasi baca telah dicatat.",
      data: result,
    };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal mencatat konfirmasi baca."),
    };
  }
}

export async function getAnnouncementReadReceiptsAction(
  announcementId: string,
): Promise<AnnouncementActionResult<AnnouncementReadStats>> {
  try {
    const actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
    await requireModuleEnabled("announcements");
    if (!canManageAnnouncements(actor.role)) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Hanya HR & GA atau Admin yang dapat melihat daftar pembaca.",
      );
    }

    const parsed = acknowledgeAnnouncementSchema.safeParse({ announcementId });
    if (!parsed.success) {
      throw new ValidationError("ID pengumuman tidak valid.");
    }

    if (isDemoMode()) {
      const stats = getDemoAnnouncementReadReceipts(parsed.data.announcementId);
      if (!stats) {
        throw new ValidationError("Pengumuman tidak ditemukan.");
      }
      return { ok: true, data: stats };
    }

    const stats = await getAnnouncementReadReceipts(
      actor,
      parsed.data.announcementId,
    );
    return { ok: true, data: stats };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal memuat statistik bukti baca."),
    };
  }
}
