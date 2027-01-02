import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import {
  announcementReads,
  announcements,
  employees,
  notifications,
} from "@/db/schema";
import { logAudit } from "@/shared/lib/audit";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  canEmployeeAcknowledgeAnnouncement,
  canManageAnnouncements,
} from "@/features/announcements/helpers";
import type { AnnouncementActor } from "@/features/announcements/queries";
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

function assertAnnouncementManager(actor: AnnouncementActor): void {
  if (!canManageAnnouncements(actor.role)) {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Hanya HR & GA atau Admin yang dapat mengelola pengumuman, memo, dan SOP.",
    );
  }
}

export async function createAnnouncement(
  actor: AnnouncementActor,
  rawInput: CreateAnnouncementInput,
) {
  assertAnnouncementManager(actor);
  const parsed = createAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data pengumuman tidak valid.",
    );
  }

  const data = parsed.data;
  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(announcements)
      .values({
        category: data.category,
        title: data.title,
        content: data.content,
        documentUrl: data.documentUrl,
        targetDepartmentId: data.targetDepartmentId,
        isPinned: data.isPinned,
        requiresAcknowledgment: data.requiresAcknowledgment,
        isActive: true,
        publishedAt: now,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        createdBy: actor.id,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (!created) {
      throw new Error("Gagal menyimpan pengumuman baru.");
    }

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "ANNOUNCEMENT_CREATED",
        entityType: "announcement",
        entityId: created.id,
        afterData: {
          category: created.category,
          title: created.title,
          targetDepartmentId: created.targetDepartmentId,
          isPinned: created.isPinned,
          requiresAcknowledgment: created.requiresAcknowledgment,
          documentUrl: created.documentUrl,
          expiresAt: created.expiresAt?.toISOString() ?? null,
        },
      },
      tx,
    );

    // Kirim notifikasi in-app ke target karyawan aktif (selain pembuat)
    const targetCondition = created.targetDepartmentId
      ? and(
          eq(employees.status, "active"),
          eq(employees.departmentId, created.targetDepartmentId),
          ne(employees.id, actor.id),
        )
      : and(eq(employees.status, "active"), ne(employees.id, actor.id));

    const targetEmployees = await tx
      .select({ id: employees.id })
      .from(employees)
      .where(targetCondition);

    if (targetEmployees.length > 0) {
      const categoryLabel = ANNOUNCEMENT_CATEGORY_LABELS[created.category];
      const prefix = created.requiresAcknowledgment
        ? "[Wajib Baca] "
        : created.isPinned
          ? "[Penting] "
          : "";
      const notifTitle = `${prefix}${categoryLabel}: ${created.title}`.slice(
        0,
        150,
      );
      const notifMessage = created.requiresAcknowledgment
        ? "Harap baca dan konfirmasi pemahaman Anda pada halaman Pengumuman & SOP."
        : `${categoryLabel} baru telah dipublikasikan di portal SERAK.`;

      await tx.insert(notifications).values(
        targetEmployees.map((emp) => ({
          employeeId: emp.id,
          type: created.requiresAcknowledgment
            ? "announcement_ack_required"
            : "announcement_published",
          title: notifTitle,
          message: notifMessage,
          targetUrl: "/announcements",
          isRead: false,
        })),
      );
    }

    return created;
  });
}

export async function updateAnnouncement(
  actor: AnnouncementActor,
  rawInput: UpdateAnnouncementInput,
) {
  assertAnnouncementManager(actor);
  const parsed = updateAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data pembaruan pengumuman tidak valid.",
    );
  }

  const data = parsed.data;
  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(announcements)
      .where(eq(announcements.id, data.id))
      .limit(1);

    if (!existing) {
      throw new ValidationError("Pengumuman tidak ditemukan.");
    }

    const [updated] = await tx
      .update(announcements)
      .set({
        category: data.category,
        title: data.title,
        content: data.content,
        documentUrl: data.documentUrl,
        targetDepartmentId: data.targetDepartmentId,
        isPinned: data.isPinned,
        requiresAcknowledgment: data.requiresAcknowledgment,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        updatedAt: now,
      })
      .where(eq(announcements.id, existing.id))
      .returning();

    if (!updated) {
      throw new Error("Gagal memperbarui pengumuman.");
    }

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "ANNOUNCEMENT_UPDATED",
        entityType: "announcement",
        entityId: updated.id,
        beforeData: {
          category: existing.category,
          title: existing.title,
          targetDepartmentId: existing.targetDepartmentId,
          isPinned: existing.isPinned,
          requiresAcknowledgment: existing.requiresAcknowledgment,
          documentUrl: existing.documentUrl,
        },
        afterData: {
          category: updated.category,
          title: updated.title,
          targetDepartmentId: updated.targetDepartmentId,
          isPinned: updated.isPinned,
          requiresAcknowledgment: updated.requiresAcknowledgment,
          documentUrl: updated.documentUrl,
        },
      },
      tx,
    );

    return updated;
  });
}

export async function togglePinAnnouncement(
  actor: AnnouncementActor,
  rawInput: TogglePinAnnouncementInput,
) {
  assertAnnouncementManager(actor);
  const parsed = togglePinAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Permintaan sematkan tidak valid.",
    );
  }

  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(announcements)
      .where(eq(announcements.id, parsed.data.id))
      .limit(1);

    if (!existing) {
      throw new ValidationError("Pengumuman tidak ditemukan.");
    }

    const [updated] = await tx
      .update(announcements)
      .set({
        isPinned: parsed.data.isPinned,
        updatedAt: now,
      })
      .where(eq(announcements.id, existing.id))
      .returning({
        id: announcements.id,
        isPinned: announcements.isPinned,
      });

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "ANNOUNCEMENT_PIN_TOGGLED",
        entityType: "announcement",
        entityId: existing.id,
        beforeData: { isPinned: existing.isPinned },
        afterData: { isPinned: parsed.data.isPinned },
      },
      tx,
    );

    return updated;
  });
}

export async function archiveAnnouncement(
  actor: AnnouncementActor,
  rawInput: ArchiveAnnouncementInput,
) {
  assertAnnouncementManager(actor);
  const parsed = archiveAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Permintaan arsip tidak valid.",
    );
  }

  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(announcements)
      .where(eq(announcements.id, parsed.data.id))
      .limit(1);

    if (!existing) {
      throw new ValidationError("Pengumuman tidak ditemukan.");
    }

    const [updated] = await tx
      .update(announcements)
      .set({
        isActive: parsed.data.isActive,
        updatedAt: now,
      })
      .where(eq(announcements.id, existing.id))
      .returning({
        id: announcements.id,
        isActive: announcements.isActive,
      });

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: parsed.data.isActive
          ? "ANNOUNCEMENT_RESTORED"
          : "ANNOUNCEMENT_ARCHIVED",
        entityType: "announcement",
        entityId: existing.id,
        beforeData: { isActive: existing.isActive },
        afterData: { isActive: parsed.data.isActive },
      },
      tx,
    );

    return updated;
  });
}

/**
 * Mencatat read receipt secara idempoten (aman bila dipanggil berulang).
 * Anti-IDOR ketat: menolak pengumuman milik divisi lain, tidak aktif, atau kedaluwarsa.
 */
export async function acknowledgeAnnouncement(
  actor: AnnouncementActor,
  rawInput: AcknowledgeAnnouncementInput,
) {
  const parsed = acknowledgeAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "ID pengumuman tidak valid.",
    );
  }

  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [announcement] = await tx
      .select({
        id: announcements.id,
        title: announcements.title,
        isActive: announcements.isActive,
        targetDepartmentId: announcements.targetDepartmentId,
        expiresAt: announcements.expiresAt,
      })
      .from(announcements)
      .where(eq(announcements.id, parsed.data.announcementId))
      .limit(1);

    if (!announcement) {
      throw new ValidationError("Pengumuman tidak ditemukan.");
    }

    if (
      !canEmployeeAcknowledgeAnnouncement(
        {
          isActive: announcement.isActive,
          targetDepartmentId: announcement.targetDepartmentId,
          expiresAt: announcement.expiresAt,
        },
        actor,
        now,
      )
    ) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda tidak memiliki akses untuk mengonfirmasi pengumuman ini.",
      );
    }

    const inserted = await tx
      .insert(announcementReads)
      .values({
        announcementId: announcement.id,
        employeeId: actor.id,
        readAt: now,
      })
      .onConflictDoNothing({
        target: [
          announcementReads.announcementId,
          announcementReads.employeeId,
        ],
      })
      .returning({
        id: announcementReads.id,
        readAt: announcementReads.readAt,
      });

    if (inserted.length > 0 && inserted[0]) {
      await logAudit(
        {
          actorEmployeeId: actor.id,
          actorRole: actor.role,
          action: "ANNOUNCEMENT_ACKNOWLEDGED",
          entityType: "announcement",
          entityId: announcement.id,
          afterData: {
            announcementTitle: announcement.title,
            readAt: inserted[0].readAt.toISOString(),
          },
        },
        tx,
      );

      return {
        announcementId: announcement.id,
        readAt: inserted[0].readAt.toISOString(),
        alreadyAcknowledged: false,
      };
    }

    const [existingRead] = await tx
      .select({ readAt: announcementReads.readAt })
      .from(announcementReads)
      .where(
        and(
          eq(announcementReads.announcementId, announcement.id),
          eq(announcementReads.employeeId, actor.id),
        ),
      )
      .limit(1);

    return {
      announcementId: announcement.id,
      readAt: (existingRead?.readAt ?? now).toISOString(),
      alreadyAcknowledged: true,
    };
  });
}
