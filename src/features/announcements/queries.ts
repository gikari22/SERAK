import { and, asc, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db";
import {
  announcementReads,
  announcements,
  departments,
  employees,
} from "@/db/schema";
import type { UserRole } from "@/shared/constants/roles";
import {
  getDemoAnnouncementReadReceipts,
  getDemoAnnouncementsForActor,
  getDemoDashboardAnnouncementHighlights,
  getDemoUnreadRequiredAnnouncementCount,
  isDemoMode,
} from "@/shared/lib/demo";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import {
  canManageAnnouncements,
  computeReadReceiptPercentage,
  isAnnouncementExpired,
  sortAnnouncementsPinnedFirst,
} from "@/features/announcements/helpers";
import type {
  AnnouncementDepartmentOption,
  AnnouncementItem,
  AnnouncementReadReceiptEntry,
  AnnouncementReadStats,
} from "@/features/announcements/types";

export interface AnnouncementActor {
  id: string;
  role: UserRole;
  departmentId: string;
}

export async function listAnnouncementsForActor(
  actor: AnnouncementActor,
  executor?: DbOrTx,
): Promise<AnnouncementItem[]> {
  if (isDemoMode() && !executor) {
    return getDemoAnnouncementsForActor(actor);
  }

  const db = executor ?? getDb();
  const isManager = canManageAnnouncements(actor.role);
  const now = new Date();

  const whereClause = isManager
    ? undefined
    : and(
        eq(announcements.isActive, true),
        or(isNull(announcements.expiresAt), gt(announcements.expiresAt, now)),
        or(
          isNull(announcements.targetDepartmentId),
          eq(announcements.targetDepartmentId, actor.departmentId),
        ),
      );

  const rows = await db
    .select({
      id: announcements.id,
      category: announcements.category,
      title: announcements.title,
      content: announcements.content,
      documentUrl: announcements.documentUrl,
      targetDepartmentId: announcements.targetDepartmentId,
      targetDepartmentCode: departments.code,
      targetDepartmentName: departments.name,
      isPinned: announcements.isPinned,
      requiresAcknowledgment: announcements.requiresAcknowledgment,
      isActive: announcements.isActive,
      publishedAt: announcements.publishedAt,
      expiresAt: announcements.expiresAt,
      createdBy: announcements.createdBy,
      createdByName: employees.fullName,
      createdAt: announcements.createdAt,
      updatedAt: announcements.updatedAt,
    })
    .from(announcements)
    .innerJoin(employees, eq(announcements.createdBy, employees.id))
    .leftJoin(departments, eq(announcements.targetDepartmentId, departments.id))
    .where(whereClause)
    .orderBy(desc(announcements.isPinned), desc(announcements.publishedAt));

  if (rows.length === 0) {
    return [];
  }

  const announcementIds = rows.map((r) => r.id);

  // Read receipt milik actor sendiri
  const myReads = await db
    .select({
      announcementId: announcementReads.announcementId,
      readAt: announcementReads.readAt,
    })
    .from(announcementReads)
    .where(
      and(
        eq(announcementReads.employeeId, actor.id),
        inArray(announcementReads.announcementId, announcementIds),
      ),
    );
  const myReadMap = new Map(
    myReads.map((r) => [r.announcementId, r.readAt.toISOString()]),
  );

  // Statistik read receipt untuk HR/GA & Admin
  const readCountsByAnnouncement = new Map<string, number>();
  let totalActiveEmployees = 0;
  const activeCountByDept = new Map<string, number>();

  if (isManager) {
    const [activeEmps, allReads] = await Promise.all([
      db
        .select({
          id: employees.id,
          departmentId: employees.departmentId,
        })
        .from(employees)
        .where(eq(employees.status, "active")),
      db
        .select({
          announcementId: announcementReads.announcementId,
          employeeId: announcementReads.employeeId,
        })
        .from(announcementReads)
        .where(inArray(announcementReads.announcementId, announcementIds)),
    ]);

    const activeEmpDeptMap = new Map<string, string>();
    for (const emp of activeEmps) {
      totalActiveEmployees += 1;
      activeEmpDeptMap.set(emp.id, emp.departmentId);
      activeCountByDept.set(
        emp.departmentId,
        (activeCountByDept.get(emp.departmentId) ?? 0) + 1,
      );
    }

    const annTargetDeptMap = new Map(
      rows.map((r) => [r.id, r.targetDepartmentId]),
    );
    for (const read of allReads) {
      const empDept = activeEmpDeptMap.get(read.employeeId);
      if (!empDept) continue; // hanya hitung karyawan aktif dalam target
      const targetDept = annTargetDeptMap.get(read.announcementId) ?? null;
      if (targetDept === null || targetDept === empDept) {
        readCountsByAnnouncement.set(
          read.announcementId,
          (readCountsByAnnouncement.get(read.announcementId) ?? 0) + 1,
        );
      }
    }
  }

  const mapped: AnnouncementItem[] = rows.map((row) => {
    const ackAt = myReadMap.get(row.id) ?? null;
    const targetAudienceCount = isManager
      ? row.targetDepartmentId
        ? (activeCountByDept.get(row.targetDepartmentId) ?? 0)
        : totalActiveEmployees
      : undefined;

    return {
      id: row.id,
      category: row.category,
      title: row.title,
      content: row.content,
      documentUrl: row.documentUrl ?? null,
      targetDepartmentId: row.targetDepartmentId ?? null,
      targetDepartmentCode: row.targetDepartmentCode ?? null,
      targetDepartmentName: row.targetDepartmentName ?? null,
      isPinned: row.isPinned,
      requiresAcknowledgment: row.requiresAcknowledgment,
      isActive: row.isActive,
      publishedAt: row.publishedAt.toISOString(),
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
      createdBy: row.createdBy,
      createdByName: row.createdByName,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      hasAcknowledged: ackAt !== null,
      acknowledgedAt: ackAt,
      ...(isManager
        ? {
            readCount: readCountsByAnnouncement.get(row.id) ?? 0,
            targetAudienceCount,
          }
        : {}),
    };
  });

  return sortAnnouncementsPinnedFirst(mapped);
}

export async function getUnreadRequiredAnnouncementCount(
  actor: AnnouncementActor,
  executor?: DbOrTx,
): Promise<number> {
  if (isDemoMode() && !executor) {
    return getDemoUnreadRequiredAnnouncementCount(actor);
  }

  const db = executor ?? getDb();
  const now = new Date();

  const requiredRows = await db
    .select({ id: announcements.id })
    .from(announcements)
    .where(
      and(
        eq(announcements.isActive, true),
        eq(announcements.requiresAcknowledgment, true),
        or(isNull(announcements.expiresAt), gt(announcements.expiresAt, now)),
        or(
          isNull(announcements.targetDepartmentId),
          eq(announcements.targetDepartmentId, actor.departmentId),
        ),
      ),
    );

  if (requiredRows.length === 0) {
    return 0;
  }

  const requiredIds = requiredRows.map((r) => r.id);
  const myReads = await db
    .select({ announcementId: announcementReads.announcementId })
    .from(announcementReads)
    .where(
      and(
        eq(announcementReads.employeeId, actor.id),
        inArray(announcementReads.announcementId, requiredIds),
      ),
    );

  const readSet = new Set(myReads.map((r) => r.announcementId));
  return requiredIds.filter((id) => !readSet.has(id)).length;
}

export async function getDashboardAnnouncementHighlights(
  actor: AnnouncementActor,
  limit = 2,
  executor?: DbOrTx,
): Promise<{
  items: AnnouncementItem[];
  unreadRequiredCount: number;
}> {
  if (isDemoMode() && !executor) {
    return getDemoDashboardAnnouncementHighlights(actor, limit);
  }

  const allVisible = await listAnnouncementsForActor(actor, executor);
  const now = new Date();
  const activeForActor = allVisible.filter(
    (item) =>
      item.isActive &&
      !isAnnouncementExpired(item.expiresAt, now) &&
      (item.targetDepartmentId === null ||
        item.targetDepartmentId === actor.departmentId),
  );

  const unreadRequiredCount = activeForActor.filter(
    (item) => item.requiresAcknowledgment && !item.hasAcknowledged,
  ).length;

  const prioritized = [...activeForActor].sort((a, b) => {
    const aUnreadReq = a.requiresAcknowledgment && !a.hasAcknowledged ? 1 : 0;
    const bUnreadReq = b.requiresAcknowledgment && !b.hasAcknowledged ? 1 : 0;
    if (aUnreadReq !== bUnreadReq) return bUnreadReq - aUnreadReq;
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  return {
    items: prioritized.slice(0, limit),
    unreadRequiredCount,
  };
}

export async function getAnnouncementReadReceipts(
  actor: AnnouncementActor,
  announcementId: string,
  executor?: DbOrTx,
): Promise<AnnouncementReadStats> {
  if (!canManageAnnouncements(actor.role)) {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Hanya HR & GA atau Admin yang dapat melihat statistik bukti baca.",
    );
  }

  if (isDemoMode() && !executor) {
    const stats = getDemoAnnouncementReadReceipts(announcementId);
    if (!stats) {
      throw new ValidationError("Pengumuman tidak ditemukan.");
    }
    return stats;
  }

  const db = executor ?? getDb();

  const [announcement] = await db
    .select({
      id: announcements.id,
      title: announcements.title,
      category: announcements.category,
      targetDepartmentId: announcements.targetDepartmentId,
      targetDepartmentCode: departments.code,
      targetDepartmentName: departments.name,
    })
    .from(announcements)
    .leftJoin(departments, eq(announcements.targetDepartmentId, departments.id))
    .where(eq(announcements.id, announcementId))
    .limit(1);

  if (!announcement) {
    throw new ValidationError("Pengumuman tidak ditemukan.");
  }

  const audienceCondition = announcement.targetDepartmentId
    ? and(
        eq(employees.status, "active"),
        eq(employees.departmentId, announcement.targetDepartmentId),
      )
    : eq(employees.status, "active");

  const [audienceRows, readRows] = await Promise.all([
    db
      .select({
        employeeId: employees.id,
        nik: employees.nik,
        fullName: employees.fullName,
        departmentCode: departments.code,
        departmentName: departments.name,
      })
      .from(employees)
      .innerJoin(departments, eq(employees.departmentId, departments.id))
      .where(audienceCondition)
      .orderBy(asc(employees.fullName)),
    db
      .select({
        employeeId: announcementReads.employeeId,
        readAt: announcementReads.readAt,
      })
      .from(announcementReads)
      .where(eq(announcementReads.announcementId, announcementId)),
  ]);

  const readMap = new Map(
    readRows.map((r) => [r.employeeId, r.readAt.toISOString()]),
  );

  const entries: AnnouncementReadReceiptEntry[] = audienceRows.map((emp) => {
    const readAt = readMap.get(emp.employeeId) ?? null;
    return {
      employeeId: emp.employeeId,
      nik: emp.nik,
      fullName: emp.fullName,
      departmentCode: emp.departmentCode,
      departmentName: emp.departmentName,
      hasRead: readAt !== null,
      readAt,
    };
  });

  // Urutkan: belum baca di atas agar HR/GA mudah menindaklanjuti
  entries.sort((a, b) => {
    if (a.hasRead !== b.hasRead) return a.hasRead ? 1 : -1;
    return a.fullName.localeCompare(b.fullName);
  });

  const readCount = entries.filter((e) => e.hasRead).length;
  const totalAudience = entries.length;

  return {
    announcementId: announcement.id,
    title: announcement.title,
    category: announcement.category,
    targetLabel: announcement.targetDepartmentId
      ? `${announcement.targetDepartmentName ?? "Divisi"} (${announcement.targetDepartmentCode ?? "-"})`
      : "Seluruh Perusahaan",
    readCount,
    totalAudience,
    percentage: computeReadReceiptPercentage(readCount, totalAudience),
    entries,
  };
}

export async function listAnnouncementDepartments(
  executor?: DbOrTx,
): Promise<AnnouncementDepartmentOption[]> {
  if (isDemoMode() && !executor) {
    const { DEMO_DEPARTMENTS } = await import("@/shared/lib/demo");
    return DEMO_DEPARTMENTS.filter((d) => d.isActive).map((d) => ({
      id: d.id,
      code: d.code,
      name: d.name,
    }));
  }

  const db = executor ?? getDb();
  return db
    .select({
      id: departments.id,
      code: departments.code,
      name: departments.name,
    })
    .from(departments)
    .where(eq(departments.isActive, true))
    .orderBy(asc(departments.code));
}
