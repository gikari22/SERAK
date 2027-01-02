import { and, eq, isNull } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db";
import {
  approverDelegations,
  employees,
  leaveBalances,
  requestApprovals,
  requests,
} from "@/db/schema";
import { logAudit } from "@/shared/lib/audit";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import type { LeavePayload } from "@/features/requests/types";
import {
  canRoleBeDelegate,
  isDelegationActiveOnDate,
} from "@/features/approvals/helpers";
import type { ApprovalActor } from "@/features/approvals/queries";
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

async function findActiveDelegationForLeadAction(
  tx: DbOrTx,
  currentLeadId: string | null,
  requesterId: string,
  actorId: string,
  now: Date,
): Promise<{
  isAuthorizedViaDelegation: boolean;
  actedOnBehalfOf: string | null;
  delegatorName: string | null;
}> {
  if (!currentLeadId) {
    return {
      isAuthorizedViaDelegation: false,
      actedOnBehalfOf: null,
      delegatorName: null,
    };
  }

  // Kasus 1: currentLeadId adalah delegator asli, dan actorId adalah delegate aktifnya
  if (currentLeadId !== actorId) {
    const rows = await tx
      .select({
        id: approverDelegations.id,
        leadId: approverDelegations.leadId,
        delegateId: approverDelegations.delegateId,
        startDate: approverDelegations.startDate,
        endDate: approverDelegations.endDate,
        isActive: approverDelegations.isActive,
        revokedAt: approverDelegations.revokedAt,
        leadName: employees.fullName,
      })
      .from(approverDelegations)
      .innerJoin(employees, eq(approverDelegations.leadId, employees.id))
      .where(
        and(
          eq(approverDelegations.leadId, currentLeadId),
          eq(approverDelegations.delegateId, actorId),
          eq(approverDelegations.isActive, true),
          isNull(approverDelegations.revokedAt),
        ),
      );

    const active = rows.find((d) => isDelegationActiveOnDate(d, now));
    if (active) {
      return {
        isAuthorizedViaDelegation: true,
        actedOnBehalfOf: active.leadId,
        delegatorName: active.leadName,
      };
    }
    return {
      isAuthorizedViaDelegation: false,
      actedOnBehalfOf: null,
      delegatorName: null,
    };
  }

  // Kasus 2: currentLeadId === actorId, cek apakah sebenarnya ditugaskan via delegasi dari managerId pemohon
  const [requester] = await tx
    .select({ managerId: employees.managerId })
    .from(employees)
    .where(eq(employees.id, requesterId))
    .limit(1);

  if (requester?.managerId && requester.managerId !== actorId) {
    const rows = await tx
      .select({
        id: approverDelegations.id,
        leadId: approverDelegations.leadId,
        delegateId: approverDelegations.delegateId,
        startDate: approverDelegations.startDate,
        endDate: approverDelegations.endDate,
        isActive: approverDelegations.isActive,
        revokedAt: approverDelegations.revokedAt,
        leadName: employees.fullName,
      })
      .from(approverDelegations)
      .innerJoin(employees, eq(approverDelegations.leadId, employees.id))
      .where(
        and(
          eq(approverDelegations.leadId, requester.managerId),
          eq(approverDelegations.delegateId, actorId),
          eq(approverDelegations.isActive, true),
          isNull(approverDelegations.revokedAt),
        ),
      );

    const active = rows.find((d) => isDelegationActiveOnDate(d, now));
    if (active) {
      return {
        isAuthorizedViaDelegation: true,
        actedOnBehalfOf: active.leadId,
        delegatorName: active.leadName,
      };
    }
  }

  return {
    isAuthorizedViaDelegation: false,
    actedOnBehalfOf: null,
    delegatorName: null,
  };
}

export async function approveHrRequest(
  actor: ApprovalActor,
  rawInput: ApproveRequestInput,
) {
  const parsed = approveRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data persetujuan tidak valid.",
    );
  }

  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(requests)
      .where(eq(requests.id, parsed.data.requestId))
      .limit(1);

    if (!existing) {
      throw new ValidationError("Pengajuan tidak ditemukan.");
    }

    if (
      existing.status !== "waiting_lead" &&
      existing.status !== "pending_hr"
    ) {
      throw new ValidationError(
        "Pengajuan ini tidak sedang menunggu persetujuan.",
      );
    }

    const isHrOrAdmin = actor.role === "hr_ga" || actor.role === "admin";

    if (existing.status === "waiting_lead") {
      const delegationCheck = await findActiveDelegationForLeadAction(
        tx,
        existing.currentLeadId,
        existing.requesterId,
        actor.id,
        now,
      );

      if (actor.role === "lead") {
        if (
          existing.currentLeadId !== actor.id &&
          !delegationCheck.isAuthorizedViaDelegation
        ) {
          throw new ForbiddenError(
            "FORBIDDEN",
            "Anda hanya dapat menyetujui pengajuan dari bawahan langsung atau delegasi aktif Anda.",
          );
        }
        if (existing.requesterId === actor.id) {
          throw new ForbiddenError(
            "FORBIDDEN",
            "Anda tidak dapat menyetujui pengajuan milik sendiri.",
          );
        }
      } else if (!isHrOrAdmin) {
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda tidak memiliki izin persetujuan tahap 1.",
        );
      }

      const nextStatus = "pending_hr" as const;
      const [updated] = await tx
        .update(requests)
        .set({ status: nextStatus, updatedAt: now })
        .where(eq(requests.id, existing.id))
        .returning({
          id: requests.id,
          requestNo: requests.requestNo,
          status: requests.status,
        });

      const defaultNote = delegationCheck.actedOnBehalfOf
        ? `Disetujui tahap 1 via delegasi atas nama ${delegationCheck.delegatorName ?? "Atasan"}, diteruskan ke HR.`
        : "Disetujui tahap 1 oleh Atasan, diteruskan ke HR.";

      await tx.insert(requestApprovals).values({
        requestId: existing.id,
        stepLevel: 1,
        actorId: actor.id,
        action: "approve",
        note: parsed.data.note || defaultNote,
      });

      await logAudit(
        {
          actorEmployeeId: actor.id,
          actorRole: actor.role,
          action: "HR_REQUEST_APPROVED_L1",
          entityType: "hr_request",
          entityId: existing.id,
          beforeData: { status: existing.status },
          afterData: {
            status: nextStatus,
            ...(delegationCheck.actedOnBehalfOf
              ? { actedOnBehalfOf: delegationCheck.actedOnBehalfOf }
              : {}),
          },
        },
        tx,
      );

      return updated;
    }

    // Tahap 2 (pending_hr -> approved): hanya HR & Admin
    if (!isHrOrAdmin) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Persetujuan final tahap 2 hanya dapat dilakukan oleh HR & GA atau Admin.",
      );
    }

    // Jika Cuti Tahunan, potong saldo leave_balances secara atomik
    if (existing.type === "leave") {
      const payload = existing.payload as LeavePayload;
      if (payload.leaveSubtype === "tahunan") {
        const leaveYear =
          Number(payload.startDate?.slice(0, 4)) || now.getUTCFullYear();

        const [balance] = await tx
          .select()
          .from(leaveBalances)
          .where(
            and(
              eq(leaveBalances.employeeId, existing.requesterId),
              eq(leaveBalances.year, leaveYear),
              eq(leaveBalances.leaveType, "tahunan"),
            ),
          )
          .limit(1);

        if (!balance) {
          throw new ValidationError(
            `Saldo cuti tahunan ${leaveYear} untuk karyawan ini belum tersedia.`,
          );
        }

        const quota = Number(balance.quotaDays);
        const used = Number(balance.usedDays);
        const nextUsed = used + Number(payload.durationDays);

        if (nextUsed > quota) {
          throw new ValidationError(
            `Saldo cuti tidak mencukupi (kuota ${quota} hari, sudah terpakai ${used} hari, diajukan ${payload.durationDays} hari).`,
          );
        }

        await tx
          .update(leaveBalances)
          .set({
            usedDays: nextUsed.toFixed(2),
            updatedAt: now,
          })
          .where(eq(leaveBalances.id, balance.id));
      }
    }

    const [updated] = await tx
      .update(requests)
      .set({ status: "approved", updatedAt: now })
      .where(eq(requests.id, existing.id))
      .returning({
        id: requests.id,
        requestNo: requests.requestNo,
        status: requests.status,
      });

    await tx.insert(requestApprovals).values({
      requestId: existing.id,
      stepLevel: 2,
      actorId: actor.id,
      action: "approve",
      note: parsed.data.note || "Disetujui final oleh HR.",
    });

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "HR_REQUEST_APPROVED_FINAL",
        entityType: "hr_request",
        entityId: existing.id,
        beforeData: { status: existing.status },
        afterData: { status: "approved" },
      },
      tx,
    );

    return updated;
  });
}

export async function rejectHrRequest(
  actor: ApprovalActor,
  rawInput: RejectRequestInput,
) {
  const parsed = rejectRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Alasan penolakan tidak valid.",
    );
  }

  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(requests)
      .where(eq(requests.id, parsed.data.requestId))
      .limit(1);

    if (!existing) {
      throw new ValidationError("Pengajuan tidak ditemukan.");
    }

    if (
      existing.status !== "waiting_lead" &&
      existing.status !== "pending_hr"
    ) {
      throw new ValidationError(
        "Pengajuan ini sudah selesai diproses dan tidak dapat ditolak.",
      );
    }

    const isHrOrAdmin = actor.role === "hr_ga" || actor.role === "admin";
    const stepLevel = existing.status === "waiting_lead" ? 1 : 2;
    let actedOnBehalfOf: string | null = null;
    let delegatorName: string | null = null;

    if (stepLevel === 1) {
      const delegationCheck = await findActiveDelegationForLeadAction(
        tx,
        existing.currentLeadId,
        existing.requesterId,
        actor.id,
        now,
      );
      actedOnBehalfOf = delegationCheck.actedOnBehalfOf;
      delegatorName = delegationCheck.delegatorName;

      if (actor.role === "lead") {
        if (
          existing.currentLeadId !== actor.id &&
          !delegationCheck.isAuthorizedViaDelegation
        ) {
          throw new ForbiddenError(
            "FORBIDDEN",
            "Anda hanya dapat menolak pengajuan dari bawahan langsung atau delegasi aktif Anda.",
          );
        }
        if (existing.requesterId === actor.id) {
          throw new ForbiddenError(
            "FORBIDDEN",
            "Anda tidak dapat menolak pengajuan milik sendiri.",
          );
        }
      } else if (!isHrOrAdmin) {
        throw new ForbiddenError("FORBIDDEN", "Tidak memiliki izin menolak.");
      }
    } else if (stepLevel === 2 && !isHrOrAdmin) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Penolakan tahap 2 hanya dapat dilakukan oleh HR & GA atau Admin.",
      );
    } else if (!isHrOrAdmin && actor.role !== "lead") {
      throw new ForbiddenError("FORBIDDEN", "Tidak memiliki izin menolak.");
    }

    const [updated] = await tx
      .update(requests)
      .set({
        status: "rejected",
        rejectReason: parsed.data.reason,
        updatedAt: now,
      })
      .where(eq(requests.id, existing.id))
      .returning({
        id: requests.id,
        requestNo: requests.requestNo,
        status: requests.status,
      });

    await tx.insert(requestApprovals).values({
      requestId: existing.id,
      stepLevel,
      actorId: actor.id,
      action: "reject",
      note: actedOnBehalfOf
        ? `[Via Delegasi atas nama ${delegatorName ?? "Atasan"}] ${parsed.data.reason}`
        : parsed.data.reason,
    });

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "HR_REQUEST_REJECTED",
        entityType: "hr_request",
        entityId: existing.id,
        beforeData: { status: existing.status },
        afterData: {
          status: "rejected",
          rejectReason: parsed.data.reason,
          ...(actedOnBehalfOf ? { actedOnBehalfOf } : {}),
        },
      },
      tx,
    );

    return updated;
  });
}

export async function createApproverDelegation(
  actor: ApprovalActor,
  rawInput: CreateDelegationInput,
) {
  const parsed = createDelegationSchema.safeParse(rawInput);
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

  const db = getDb();

  return db.transaction(async (tx) => {
    const [delegate] = await tx
      .select({
        id: employees.id,
        fullName: employees.fullName,
        nik: employees.nik,
        role: employees.role,
        status: employees.status,
      })
      .from(employees)
      .where(eq(employees.id, parsed.data.delegateId))
      .limit(1);

    if (!delegate || delegate.status !== "active") {
      throw new ValidationError(
        "Kandidat delegasi tidak ditemukan atau tidak aktif.",
      );
    }

    if (!canRoleBeDelegate(delegate.role)) {
      throw new ValidationError(
        "Kandidat delegasi harus memiliki role Atasan/Lead, HR/GA, atau Admin.",
      );
    }

    const cleanReason = parsed.data.reason?.trim() || null;

    const [created] = await tx
      .insert(approverDelegations)
      .values({
        leadId: actor.id,
        delegateId: delegate.id,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        reason: cleanReason,
        isActive: true,
        createdBy: actor.id,
      })
      .returning({ id: approverDelegations.id });

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "APPROVER_DELEGATION_CREATED",
        entityType: "approver_delegation",
        entityId: created?.id ?? null,
        afterData: {
          delegatorEmployeeId: actor.id,
          delegateEmployeeId: delegate.id,
          delegateId: delegate.id,
          delegateNik: delegate.nik,
          startDate: parsed.data.startDate,
          endDate: parsed.data.endDate,
          reason: cleanReason,
        },
      },
      tx,
    );

    return {
      id: created?.id ?? "",
      delegateName: delegate.fullName,
      delegateNik: delegate.nik,
    };
  });
}

export async function revokeApproverDelegation(
  actor: ApprovalActor,
  rawInput: RevokeDelegationInput,
) {
  const parsed = revokeDelegationSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "ID delegasi tidak valid.",
    );
  }

  const db = getDb();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(approverDelegations)
      .where(eq(approverDelegations.id, parsed.data.delegationId))
      .limit(1);

    if (!existing) {
      throw new ValidationError("Data delegasi tidak ditemukan.");
    }

    const isOwner = existing.leadId === actor.id;
    const isHrOrAdmin = actor.role === "hr_ga" || actor.role === "admin";
    if (!isOwner && !isHrOrAdmin) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda tidak memiliki izin mengakhiri delegasi ini.",
      );
    }

    const revokedAt = new Date();
    await tx
      .update(approverDelegations)
      .set({ isActive: false, revokedAt })
      .where(eq(approverDelegations.id, existing.id));

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "APPROVER_DELEGATION_REVOKED",
        entityType: "approver_delegation",
        entityId: existing.id,
        beforeData: { isActive: existing.isActive, revokedAt: null },
        afterData: { isActive: false, revokedAt: revokedAt.toISOString() },
      },
      tx,
    );

    return { id: existing.id };
  });
}