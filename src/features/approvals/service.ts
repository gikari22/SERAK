import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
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
      if (actor.role === "lead") {
        if (existing.currentLeadId !== actor.id) {
          throw new ForbiddenError(
            "FORBIDDEN",
            "Anda hanya dapat menyetujui pengajuan dari bawahan langsung Anda.",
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

      await tx.insert(requestApprovals).values({
        requestId: existing.id,
        stepLevel: 1,
        actorId: actor.id,
        action: "approve",
        note:
          parsed.data.note ||
          "Disetujui tahap 1 oleh Atasan, diteruskan ke HR.",
      });

      await logAudit(
        {
          actorEmployeeId: actor.id,
          actorRole: actor.role,
          action: "HR_REQUEST_APPROVED_L1",
          entityType: "hr_request",
          entityId: existing.id,
          beforeData: { status: existing.status },
          afterData: { status: nextStatus },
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

    if (stepLevel === 1 && actor.role === "lead") {
      if (existing.currentLeadId !== actor.id) {
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda hanya dapat menolak pengajuan dari bawahan langsung Anda.",
        );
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
      note: parsed.data.reason,
    });

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "HR_REQUEST_REJECTED",
        entityType: "hr_request",
        entityId: existing.id,
        beforeData: { status: existing.status },
        afterData: { status: "rejected", rejectReason: parsed.data.reason },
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

    const [created] = await tx
      .insert(approverDelegations)
      .values({
        leadId: actor.id,
        delegateId: delegate.id,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        isActive: true,
      })
      .returning({ id: approverDelegations.id });

    // Jika delegasi berlaku hari ini, alihkan antrean waiting_lead yang masih menggantung
    const todayIso = new Date().toISOString().slice(0, 10);
    if (parsed.data.startDate <= todayIso && parsed.data.endDate >= todayIso) {
      await tx
        .update(requests)
        .set({ currentLeadId: delegate.id, updatedAt: new Date() })
        .where(
          and(
            eq(requests.currentLeadId, actor.id),
            eq(requests.status, "waiting_lead"),
          ),
        );
    }

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "APPROVER_DELEGATION_CREATED",
        entityType: "approver_delegation",
        entityId: created?.id ?? null,
        afterData: {
          delegateId: delegate.id,
          delegateNik: delegate.nik,
          startDate: parsed.data.startDate,
          endDate: parsed.data.endDate,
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

    await tx
      .update(approverDelegations)
      .set({ isActive: false })
      .where(eq(approverDelegations.id, existing.id));

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "APPROVER_DELEGATION_REVOKED",
        entityType: "approver_delegation",
        entityId: existing.id,
        beforeData: { isActive: existing.isActive },
        afterData: { isActive: false },
      },
      tx,
    );

    return { id: existing.id };
  });
}