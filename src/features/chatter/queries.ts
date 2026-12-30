import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db";
import {
  assetLoans,
  assets,
  auditLogs,
  employees,
  recordNotes,
  requests,
  tickets,
} from "@/db/schema";
import { USER_ROLES, type UserRole } from "@/shared/constants/roles";
import {
  getDemoChatterEntityTarget,
  getDemoRecordAuditLogs,
  getDemoRecordNotes,
  isDemoMode,
} from "@/shared/lib/demo";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/shared/lib/errors";
import {
  formatDateTimeWib,
  formatRupiah,
  ROLE_LABELS,
} from "@/shared/lib/format";
import { getRecordChatterSchema } from "@/features/chatter/schemas";
import {
  AUDIT_ENTITY_TYPE_ALIASES,
  type ChatterActor,
  type ChatterAuditTimelineItem,
  type ChatterEntityType,
  type ChatterNoteTimelineItem,
  type ChatterTimelineItem,
  type EntityAuthorizationTarget,
  type RawChatterAuditRecord,
  type RawChatterNoteRecord,
} from "@/features/chatter/types";

export function canManageInternalNotes(role: UserRole): boolean {
  return role === "hr_ga" || role === "admin";
}

function normalizeUserRole(raw: string | null | undefined): UserRole | null {
  if (!raw) {
    return null;
  }
  return (USER_ROLES as readonly string[]).includes(raw)
    ? (raw as UserRole)
    : null;
}

export function assertCanAccessChatterEntity(
  actor: ChatterActor,
  target: EntityAuthorizationTarget | null,
): void {
  if (!target) {
    throw new NotFoundError("Data record tidak ditemukan.");
  }

  if (actor.role === "hr_ga" || actor.role === "admin") {
    return;
  }

  if (actor.role === "lead") {
    switch (target.entityType) {
      case "asset":
        return;
      case "asset_loan":
        if (
          target.employeeId === actor.id ||
          target.borrowerDepartmentId === actor.departmentId ||
          target.borrowerManagerId === actor.id
        ) {
          return;
        }
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda hanya dapat mengakses pinjaman aset milik sendiri atau anggota departemen Anda.",
        );
      case "request":
        if (
          target.requesterId === actor.id ||
          target.departmentId === actor.departmentId ||
          target.currentLeadId === actor.id
        ) {
          return;
        }
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda hanya dapat mengakses pengajuan milik sendiri atau anggota departemen Anda.",
        );
      case "ticket":
        if (
          target.reporterId === actor.id ||
          target.assigneeId === actor.id ||
          target.sourceDepartmentId === actor.departmentId ||
          target.targetDepartmentId === actor.departmentId
        ) {
          return;
        }
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda hanya dapat mengakses tiket milik sendiri atau tiket departemen Anda.",
        );
      case "employee":
        if (
          target.id === actor.id ||
          target.departmentId === actor.departmentId ||
          target.managerId === actor.id
        ) {
          return;
        }
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda hanya dapat mengakses profil milik sendiri atau anggota departemen Anda.",
        );
    }
  }

  // actor.role === "employee"
  switch (target.entityType) {
    case "asset":
      return;
    case "asset_loan":
      if (target.employeeId === actor.id) {
        return;
      }
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda hanya dapat mengakses riwayat peminjaman aset milik sendiri.",
      );
    case "request":
      if (target.requesterId === actor.id) {
        return;
      }
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda hanya dapat mengakses pengajuan HR milik sendiri.",
      );
    case "ticket":
      if (
        target.reporterId === actor.id ||
        target.assigneeId === actor.id
      ) {
        return;
      }
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda hanya dapat mengakses chatter tiket di mana Anda tercatat sebagai pelapor atau PIC.",
      );
    case "employee":
      if (target.id === actor.id) {
        return;
      }
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda hanya dapat mengakses catatan profil milik sendiri.",
      );
  }
}

export async function resolveEntityAuthorizationTarget(
  entityType: ChatterEntityType,
  entityId: string,
  actor: ChatterActor,
  executor?: DbOrTx,
): Promise<EntityAuthorizationTarget | null> {
  if (isDemoMode() && !executor) {
    return getDemoChatterEntityTarget(entityType, entityId, actor);
  }

  const db = executor ?? getDb();

  switch (entityType) {
    case "asset": {
      const [row] = await db
        .select({ id: assets.id })
        .from(assets)
        .where(eq(assets.id, entityId))
        .limit(1);
      return row ? { entityType: "asset", id: row.id } : null;
    }
    case "asset_loan": {
      const [row] = await db
        .select({
          id: assetLoans.id,
          employeeId: assetLoans.employeeId,
          borrowerDepartmentId: employees.departmentId,
          borrowerManagerId: employees.managerId,
        })
        .from(assetLoans)
        .innerJoin(employees, eq(assetLoans.employeeId, employees.id))
        .where(eq(assetLoans.id, entityId))
        .limit(1);
      return row
        ? {
            entityType: "asset_loan",
            id: row.id,
            employeeId: row.employeeId,
            borrowerDepartmentId: row.borrowerDepartmentId,
            borrowerManagerId: row.borrowerManagerId,
          }
        : null;
    }
    case "request": {
      const [row] = await db
        .select({
          id: requests.id,
          requesterId: requests.requesterId,
          departmentId: requests.departmentId,
          currentLeadId: requests.currentLeadId,
        })
        .from(requests)
        .where(eq(requests.id, entityId))
        .limit(1);
      return row
        ? {
            entityType: "request",
            id: row.id,
            requesterId: row.requesterId,
            departmentId: row.departmentId,
            currentLeadId: row.currentLeadId,
          }
        : null;
    }
    case "ticket": {
      const [row] = await db
        .select({
          id: tickets.id,
          reporterId: tickets.reporterId,
          assigneeId: tickets.assigneeId,
          sourceDepartmentId: tickets.sourceDepartmentId,
          targetDepartmentId: tickets.targetDepartmentId,
        })
        .from(tickets)
        .where(eq(tickets.id, entityId))
        .limit(1);
      return row
        ? {
            entityType: "ticket",
            id: row.id,
            reporterId: row.reporterId,
            assigneeId: row.assigneeId,
            sourceDepartmentId: row.sourceDepartmentId,
            targetDepartmentId: row.targetDepartmentId,
          }
        : null;
    }
    case "employee": {
      const [row] = await db
        .select({
          id: employees.id,
          departmentId: employees.departmentId,
          managerId: employees.managerId,
        })
        .from(employees)
        .where(eq(employees.id, entityId))
        .limit(1);
      return row
        ? {
            entityType: "employee",
            id: row.id,
            departmentId: row.departmentId,
            managerId: row.managerId,
          }
        : null;
    }
  }
}

const STATUS_DISPLAY_LABELS: Readonly<Record<string, string>> = {
  tersedia: "Tersedia",
  dipinjam: "Dipinjam",
  terlambat: "Terlambat",
  rusak: "Aset Rusak",
  dikembalikan: "Dikembalikan",
  dibatalkan: "Dibatalkan",
  draft: "Draf",
  waiting_lead: "Menunggu Atasan",
  pending_hr: "Menunggu HR",
  approved: "Disetujui",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
  open: "Terbuka",
  in_progress: "Sedang Dikerjakan",
  waiting: "Menunggu Respon",
  resolved: "Selesai",
  closed: "Ditutup",
  active: "Aktif",
  frozen: "Dibekukan",
  resigned: "Resign",
  terminated: "Diberhentikan",
};

function humanizeStatus(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) {
    return null;
  }
  return STATUS_DISPLAY_LABELS[raw] ?? raw;
}

function readStringField(
  obj: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  const val = obj?.[key];
  return typeof val === "string" && val.trim() ? val.trim() : null;
}

export function formatAuditActionSummary(
  action: string,
  beforeData: Record<string, unknown> | null | undefined,
  afterData: Record<string, unknown> | null | undefined,
  viewerRole: UserRole,
): { actionLabel: string; detailText: string | null } {
  const normalized = action.trim().toUpperCase();
  const canSeeSensitiveHr = canManageInternalNotes(viewerRole);

  switch (normalized) {
    case "ASSET_CREATE": {
      const code = readStringField(afterData, "code");
      return {
        actionLabel: code
          ? `Mendaftarkan aset baru ke katalog (${code})`
          : "Mendaftarkan aset baru ke katalog",
        detailText: null,
      };
    }
    case "ASSET_UPDATE": {
      const prevStatus = humanizeStatus(beforeData?.status);
      const nextStatus = humanizeStatus(afterData?.status);
      const statusDiff =
        prevStatus && nextStatus && prevStatus !== nextStatus
          ? `Status: ${prevStatus} → ${nextStatus}`
          : null;
      return {
        actionLabel: "Memperbarui data & kondisi aset",
        detailText: statusDiff,
      };
    }
    case "ASSET_LOAN_AUTO_CANCEL_DRAFTS":
      return {
        actionLabel: "Membatalkan otomatis draf pinjaman lain pada aset ini",
        detailText: readStringField(afterData, "reason"),
      };
    case "ASSET_LOAN_DRAFT_CREATE": {
      const loanNo = readStringField(afterData, "loanNo");
      return {
        actionLabel: loanNo
          ? `Mengajukan peminjaman aset (${loanNo})`
          : "Mengajukan peminjaman aset",
        detailText: null,
      };
    }
    case "ASSET_LOAN_APPROVE":
      return {
        actionLabel: "Menyetujui & menyerahkan pinjaman aset",
        detailText: "Status: Draf → Dipinjam",
      };
    case "ASSET_LOAN_CANCEL":
      return {
        actionLabel: "Membatalkan pengajuan peminjaman aset",
        detailText: readStringField(afterData, "reason"),
      };
    case "ASSET_LOAN_REJECT":
      return {
        actionLabel: "Menolak pengajuan peminjaman aset",
        detailText: readStringField(afterData, "reason"),
      };
    case "ASSET_LOAN_RETURN": {
      const fine = Number(afterData?.fineAmountSnapshot ?? 0);
      const lateDays = Number(afterData?.lateDaysSnapshot ?? 0);
      const detail =
        fine > 0
          ? `Terlambat ${lateDays} hari · Denda final ${formatRupiah(fine)}`
          : "Dikembalikan tepat waktu tanpa denda";
      return {
        actionLabel: "Mengonfirmasi pengembalian fisik aset",
        detailText: detail,
      };
    }
    case "HR_REQUEST_DRAFT_CREATED":
      return {
        actionLabel: "Menyimpan pengajuan HR sebagai draf",
        detailText: null,
      };
    case "HR_REQUEST_SUBMITTED":
      return {
        actionLabel: "Mengirim pengajuan HR ke alur persetujuan",
        detailText: readStringField(afterData, "note"),
      };
    case "HR_REQUEST_APPROVED_L1":
      return {
        actionLabel: "Menyetujui pengajuan tahap 1 (Atasan → HR)",
        detailText: readStringField(afterData, "note"),
      };
    case "HR_REQUEST_APPROVED_FINAL":
      return {
        actionLabel: "Menyetujui final pengajuan HR (Tahap 2)",
        detailText: readStringField(afterData, "note"),
      };
    case "HR_REQUEST_REJECTED":
      return {
        actionLabel: "Menolak pengajuan HR",
        detailText:
          readStringField(afterData, "rejectReason") ??
          readStringField(afterData, "note"),
      };
    case "HR_REQUEST_CANCELLED":
      return {
        actionLabel: "Membatalkan pengajuan HR",
        detailText: readStringField(afterData, "note"),
      };
    case "HR_REQUEST_ESCALATED":
      return {
        actionLabel:
          "Eskalasi otomatis ke antrean HR (batas respon Lead terlewati)",
        detailText: readStringField(afterData, "note"),
      };
    case "TICKET_CREATED": {
      const ticketNo = readStringField(afterData, "ticketNo");
      return {
        actionLabel: ticketNo
          ? `Membuat tiket operasional baru (${ticketNo})`
          : "Membuat tiket operasional baru",
        detailText: null,
      };
    }
    case "TICKET_UPDATED": {
      const prevStatus = humanizeStatus(beforeData?.status);
      const nextStatus = humanizeStatus(afterData?.status);
      const erpRef = readStringField(afterData, "erpRefNumber");
      const parts: string[] = [];
      if (prevStatus && nextStatus && prevStatus !== nextStatus) {
        parts.push(`Status: ${prevStatus} → ${nextStatus}`);
      } else if (nextStatus) {
        parts.push(`Status: ${nextStatus}`);
      }
      if (erpRef) {
        parts.push(`Ref ERP: ${erpRef}`);
      }
      return {
        actionLabel: "Memperbarui status & penugasan tiket",
        detailText: parts.length > 0 ? parts.join(" · ") : null,
      };
    }
    case "TICKET_COMMENT_ADDED":
      return {
        actionLabel: "Menambahkan balasan pada thread diskusi tiket",
        detailText: null,
      };
    case "EMPLOYEE_CREATE":
      return {
        actionLabel: "Mendaftarkan profil karyawan di direktori SERAK",
        detailText: null,
      };
    case "EMPLOYEE_UPDATE":
      return {
        actionLabel: "Memperbarui data profil karyawan",
        detailText: null,
      };
    case "EMPLOYEE_PASSWORD_RESET":
      return {
        actionLabel: "Mereset password sementara akun karyawan",
        detailText: null,
      };
    case "EMPLOYEE_FREEZE":
      return {
        actionLabel: "Membekukan sementara akses akun karyawan",
        detailText: canSeeSensitiveHr
          ? readStringField(afterData, "exitReason")
          : null,
      };
    case "EMPLOYEE_UNFREEZE":
      return {
        actionLabel: "Mengaktifkan kembali akses akun karyawan",
        detailText: null,
      };
    case "EMPLOYEE_OFFBOARD": {
      const nextStatus = humanizeStatus(afterData?.status);
      return {
        actionLabel: nextStatus
          ? `Memproses offboarding karyawan (${nextStatus})`
          : "Memproses offboarding karyawan",
        detailText: canSeeSensitiveHr
          ? readStringField(afterData, "exitReason")
          : null,
      };
    }
    case "EMPLOYEE_REHIRE":
      return {
        actionLabel:
          "Mengaktifkan kembali (rehire) karyawan pada periode kerja baru",
        detailText: null,
      };
    default: {
      const readable = normalized
        .split("_")
        .filter(Boolean)
        .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
        .join(" ");
      return {
        actionLabel: `Aktivitas sistem: ${readable || action}`,
        detailText: null,
      };
    }
  }
}

function toIsoString(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return new Date(0).toISOString();
  }
  return date.toISOString();
}

export function mapRawNoteToTimelineItem(
  note: RawChatterNoteRecord,
): ChatterNoteTimelineItem {
  const iso = toIsoString(note.createdAt);
  return {
    id: note.id,
    kind: "note",
    entityType: note.entityType,
    entityId: note.entityId,
    body: note.body,
    isInternal: note.isInternal,
    actorId: note.authorId,
    actorName: note.authorName,
    actorNik: note.authorNik,
    actorRole: note.authorRole,
    actorRoleLabel: ROLE_LABELS[note.authorRole],
    createdAt: iso,
    createdAtWib: formatDateTimeWib(iso),
  };
}

export function mapRawAuditToTimelineItem(
  audit: RawChatterAuditRecord,
  entityType: ChatterEntityType,
  entityId: string,
  viewerRole: UserRole,
): ChatterAuditTimelineItem {
  const iso = toIsoString(audit.createdAt);
  const parsedRole = normalizeUserRole(audit.actorRole);
  const summary = formatAuditActionSummary(
    audit.action,
    audit.beforeData,
    audit.afterData,
    viewerRole,
  );

  return {
    id: `audit-${String(audit.id)}`,
    kind: "audit",
    entityType,
    entityId,
    action: audit.action,
    actionLabel: summary.actionLabel,
    detailText: summary.detailText,
    actorId: audit.actorEmployeeId,
    actorName: audit.actorName?.trim() || "Sistem SERAK",
    actorNik: audit.actorNik,
    actorRole: parsedRole,
    actorRoleLabel: parsedRole ? ROLE_LABELS[parsedRole] : "Sistem Otomatis",
    createdAt: iso,
    createdAtWib: formatDateTimeWib(iso),
  };
}

export function buildChatterTimeline(params: {
  entityType: ChatterEntityType;
  entityId: string;
  viewerRole: UserRole;
  notes: readonly RawChatterNoteRecord[];
  audits: readonly RawChatterAuditRecord[];
}): ChatterTimelineItem[] {
  const includeInternal = canManageInternalNotes(params.viewerRole);

  const noteItems = params.notes
    .filter((note) => includeInternal || !note.isInternal)
    .map(mapRawNoteToTimelineItem);

  const auditItems = params.audits.map((audit) =>
    mapRawAuditToTimelineItem(
      audit,
      params.entityType,
      params.entityId,
      params.viewerRole,
    ),
  );

  return [...auditItems, ...noteItems].sort((a, b) => {
    const timeDiff =
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    if (a.kind !== b.kind) {
      return a.kind === "audit" ? -1 : 1;
    }
    return a.id.localeCompare(b.id);
  });
}

export async function listRecordChatter(
  actor: ChatterActor,
  entityType: ChatterEntityType,
  entityId: string,
  executor?: DbOrTx,
): Promise<ChatterTimelineItem[]> {
  const parsed = getRecordChatterSchema.safeParse({ entityType, entityId });
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Parameter chatter tidak valid.",
    );
  }

  const validType = parsed.data.entityType;
  const validId = parsed.data.entityId;

  const target = await resolveEntityAuthorizationTarget(
    validType,
    validId,
    actor,
    executor,
  );
  assertCanAccessChatterEntity(actor, target);

  const includeInternal = canManageInternalNotes(actor.role);

  if (isDemoMode() && !executor) {
    const notes = getDemoRecordNotes(validType, validId, includeInternal);
    const audits = getDemoRecordAuditLogs(validType, validId);
    return buildChatterTimeline({
      entityType: validType,
      entityId: validId,
      viewerRole: actor.role,
      notes,
      audits,
    });
  }

  const db = executor ?? getDb();

  const noteConditions = [
    eq(recordNotes.entityType, validType),
    eq(recordNotes.entityId, validId),
    ...(includeInternal ? [] : [eq(recordNotes.isInternal, false)]),
  ];

  const [noteRows, auditRows] = await Promise.all([
    db
      .select({
        id: recordNotes.id,
        entityType: recordNotes.entityType,
        entityId: recordNotes.entityId,
        authorId: recordNotes.authorId,
        authorNik: employees.nik,
        authorName: employees.fullName,
        authorRole: employees.role,
        body: recordNotes.body,
        isInternal: recordNotes.isInternal,
        createdAt: recordNotes.createdAt,
      })
      .from(recordNotes)
      .innerJoin(employees, eq(recordNotes.authorId, employees.id))
      .where(and(...noteConditions))
      .orderBy(asc(recordNotes.createdAt)),

    db
      .select({
        id: auditLogs.id,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        action: auditLogs.action,
        actorEmployeeId: auditLogs.actorEmployeeId,
        actorNik: employees.nik,
        actorName: employees.fullName,
        actorRole: auditLogs.actorRole,
        beforeData: auditLogs.beforeData,
        afterData: auditLogs.afterData,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(employees, eq(auditLogs.actorEmployeeId, employees.id))
      .where(
        and(
          eq(auditLogs.entityId, validId),
          inArray(auditLogs.entityType, [
            ...AUDIT_ENTITY_TYPE_ALIASES[validType],
          ]),
        ),
      )
      .orderBy(asc(auditLogs.createdAt)),
  ]);

  return buildChatterTimeline({
    entityType: validType,
    entityId: validId,
    viewerRole: actor.role,
    notes: noteRows,
    audits: auditRows.map((row) => ({
      ...row,
      beforeData: (row.beforeData as Record<string, unknown> | null) ?? null,
      afterData: (row.afterData as Record<string, unknown> | null) ?? null,
    })),
  });
}
