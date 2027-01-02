import { and, eq, gte, isNull, lte } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db";
import {
  approvalRules,
  approverDelegations,
  employees,
  requestApprovals,
  requests,
} from "@/db/schema";
import { DEFAULT_APPROVAL_RULES } from "@/shared/constants/defaults";
import { logAudit } from "@/shared/lib/audit";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import {
  calculateAnnualLeaveEntitlement,
  calculateOvertimeCompensation,
} from "@/shared/lib/hr-rules";
import { nextDocNumber, type DocType } from "@/shared/lib/sequences";
import {
  getHrCompensationPolicy,
  getMyLeaveBalance,
  type RequestActor,
} from "@/features/requests/queries";
import {
  cancelHrRequestSchema,
  createHrRequestSchema,
  submitDraftHrRequestSchema,
  type CancelHrRequestInput,
  type CreateHrRequestInput,
  type SubmitDraftHrRequestInput,
} from "@/features/requests/schemas";
import type { LeavePayload, RequestType } from "@/features/requests/types";
import { toWibDateString } from "@/features/approvals/helpers";
import { createNotification } from "@/shared/lib/notifications";

const REQUEST_TYPE_TO_DOC_TYPE: Record<RequestType, DocType> = {
  leave: "CUTI",
  permit: "IZIN",
  overtime: "SPL",
  attendance_fix: "ABS",
};

async function resolveApprovalRouting(
  tx: DbOrTx,
  managerId: string | null,
  requestType: RequestType,
  now: Date,
) {
  if (!managerId) {
    // Jika karyawan tidak memiliki atasan langsung (misal Lead/HR/Admin), langsung masuk HR
    return {
      status: "pending_hr" as const,
      currentLeadId: null,
      leadWarningAt: null,
      leadDeadlineAt: null,
    };
  }

  const todayIso = toWibDateString(now);

  // Cek apakah atasan sedang mendelegasikan approval hari ini (WIB)
  const [delegation] = await tx
    .select({ delegateId: approverDelegations.delegateId })
    .from(approverDelegations)
    .where(
      and(
        eq(approverDelegations.leadId, managerId),
        eq(approverDelegations.isActive, true),
        isNull(approverDelegations.revokedAt),
        lte(approverDelegations.startDate, todayIso),
        gte(approverDelegations.endDate, todayIso),
      ),
    )
    .limit(1);

  const currentLeadId = delegation?.delegateId ?? managerId;

  const [rule] = await tx
    .select({
      warningAfterMinutes: approvalRules.warningAfterMinutes,
      escalateAfterMinutes: approvalRules.escalateAfterMinutes,
    })
    .from(approvalRules)
    .where(
      and(
        eq(approvalRules.requestType, requestType),
        eq(approvalRules.isActive, true),
      ),
    )
    .limit(1);

  const fallback = DEFAULT_APPROVAL_RULES.find(
    (r) => r.requestType === requestType,
  );
  const warnMin = rule?.warningAfterMinutes ?? fallback?.warningAfterMinutes ?? 120;
  const escMin = rule?.escalateAfterMinutes ?? fallback?.escalateAfterMinutes ?? 240;

  return {
    status: "waiting_lead" as const,
    currentLeadId,
    leadWarningAt: new Date(now.getTime() + warnMin * 60_000),
    leadDeadlineAt: new Date(now.getTime() + escMin * 60_000),
  };
}

async function assertAnnualLeaveEligible(
  tx: DbOrTx,
  employeeId: string,
  contractType: "harian_lepas" | "pkwt" | "pkwtt",
  currentJoinDate: string,
  payload: LeavePayload,
) {
  if (payload.leaveSubtype !== "tahunan") {
    return;
  }

  const policy = await getHrCompensationPolicy(tx);
  const todayIso = new Date().toISOString().slice(0, 10);
  const entitlement = calculateAnnualLeaveEntitlement(
    contractType,
    currentJoinDate,
    todayIso,
    policy,
  );

  if (!entitlement.eligible) {
    throw new ValidationError(entitlement.reason);
  }

  const leaveYear = Number(payload.startDate.slice(0, 4)) || new Date().getUTCFullYear();
  const balance = await getMyLeaveBalance(employeeId, leaveYear, tx);
  if (payload.durationDays > balance.remainingDays) {
    throw new ValidationError(
      `Sisa cuti tahunan ${leaveYear} tidak mencukupi (tersisa ${balance.remainingDays} hari, diajukan ${payload.durationDays} hari).`,
    );
  }
}

export async function createHrRequest(
  actor: RequestActor,
  rawInput: CreateHrRequestInput,
) {
  const parsed = createHrRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data pengajuan HR tidak valid.",
    );
  }

  const { payload, saveAsDraft } = parsed.data;
  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [requester] = await tx
      .select({
        id: employees.id,
        departmentId: employees.departmentId,
        managerId: employees.managerId,
        contractType: employees.contractType,
        currentJoinDate: employees.currentJoinDate,
      })
      .from(employees)
      .where(eq(employees.id, actor.id))
      .limit(1);

    if (!requester) {
      throw new ValidationError("Data karyawan pemohon tidak ditemukan.");
    }

    if (payload.kind === "leave") {
      await assertAnnualLeaveEligible(
        tx,
        requester.id,
        requester.contractType,
        requester.currentJoinDate,
        payload,
      );
    }

    // Simpan snapshot estimasi nominal lembur sesuai jenis kontrak saat pengajuan
    let storedPayload: Record<string, unknown> = { ...payload };
    if (payload.kind === "overtime") {
      const policy = await getHrCompensationPolicy(tx);
      const comp = calculateOvertimeCompensation(
        requester.contractType,
        payload.durationHours,
        policy,
      );
      storedPayload = {
        ...payload,
        contractTypeSnapshot: requester.contractType,
        estimatedHourlyRate: comp.hourlyRate,
        estimatedOvertimePay: comp.totalPay,
      };
    }

    const docType = REQUEST_TYPE_TO_DOC_TYPE[payload.kind];
    const requestNo = await nextDocNumber(docType, { executor: tx });

    const routing = saveAsDraft
      ? {
          status: "draft" as const,
          currentLeadId: null,
          leadWarningAt: null,
          leadDeadlineAt: null,
        }
      : await resolveApprovalRouting(tx, requester.managerId, payload.kind, now);

    const [created] = await tx
      .insert(requests)
      .values({
        requestNo,
        type: payload.kind,
        requesterId: requester.id,
        departmentId: requester.departmentId,
        currentLeadId: routing.currentLeadId,
        status: routing.status,
        submittedAt: saveAsDraft ? null : now,
        leadWarningAt: routing.leadWarningAt,
        leadDeadlineAt: routing.leadDeadlineAt,
        payload: storedPayload,
        attachmentKey: null,
      })
      .returning({
        id: requests.id,
        requestNo: requests.requestNo,
        status: requests.status,
      });

    if (!created) {
      throw new Error("Gagal menyimpan pengajuan HR.");
    }

    if (!saveAsDraft) {
      await tx.insert(requestApprovals).values({
        requestId: created.id,
        stepLevel: 1,
        actorId: requester.id,
        action: "submit",
        note:
          routing.status === "pending_hr"
            ? "Diajukan langsung ke HR (tanpa atasan langsung)."
            : "Pengajuan dikirim ke atasan langsung.",
      });
      if (routing.currentLeadId) {
        await createNotification(
          {
            employeeId: routing.currentLeadId,
            type: "approval_needed",
            title: `Pengajuan Baru: ${created.requestNo}`,
            message: "Ada pengajuan HR baru dari tim Anda yang menunggu persetujuan.",
            targetUrl: "/approvals",
          },
          tx,
        );
      }
    }

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: saveAsDraft ? "HR_REQUEST_DRAFT_CREATED" : "HR_REQUEST_SUBMITTED",
        entityType: "hr_request",
        entityId: created.id,
        afterData: {
          requestNo: created.requestNo,
          type: payload.kind,
          status: created.status,
        },
      },
      tx,
    );

    return created;
  });
}

export async function submitDraftHrRequest(
  actor: RequestActor,
  rawInput: SubmitDraftHrRequestInput,
) {
  const parsed = submitDraftHrRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "ID pengajuan tidak valid.",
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

    if (existing.requesterId !== actor.id) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda hanya dapat mengirim pengajuan milik sendiri.",
      );
    }

    if (existing.status !== "draft") {
      throw new ValidationError("Hanya pengajuan berstatus draft yang dapat dikirim.");
    }

    const [requester] = await tx
      .select({
        id: employees.id,
        managerId: employees.managerId,
        contractType: employees.contractType,
        currentJoinDate: employees.currentJoinDate,
      })
      .from(employees)
      .where(eq(employees.id, actor.id))
      .limit(1);

    if (!requester) {
      throw new ValidationError("Data karyawan tidak ditemukan.");
    }

    if (existing.type === "leave") {
      await assertAnnualLeaveEligible(
        tx,
        requester.id,
        requester.contractType,
        requester.currentJoinDate,
        existing.payload as LeavePayload,
      );
    }

    const routing = await resolveApprovalRouting(
      tx,
      requester.managerId,
      existing.type,
      now,
    );

    const [updated] = await tx
      .update(requests)
      .set({
        status: routing.status,
        currentLeadId: routing.currentLeadId,
        submittedAt: now,
        leadWarningAt: routing.leadWarningAt,
        leadDeadlineAt: routing.leadDeadlineAt,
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
      stepLevel: 1,
      actorId: actor.id,
      action: "submit",
      note: "Draft dikirim untuk proses persetujuan.",
    });

    if (routing.currentLeadId) {
      await createNotification(
        {
          employeeId: routing.currentLeadId,
          type: "approval_needed",
          title: `Pengajuan Baru: ${existing.requestNo}`,
          message: "Ada pengajuan HR baru dari tim Anda yang menunggu persetujuan.",
          targetUrl: "/approvals",
        },
        tx,
      );
    }

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "HR_REQUEST_SUBMITTED",
        entityType: "hr_request",
        entityId: existing.id,
        beforeData: { status: existing.status },
        afterData: { status: routing.status },
      },
      tx,
    );

    return updated;
  });
}

export async function cancelHrRequest(
  actor: RequestActor,
  rawInput: CancelHrRequestInput,
) {
  const parsed = cancelHrRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data pembatalan tidak valid.",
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

    const isOwner = existing.requesterId === actor.id;
    const isHrOrAdmin = actor.role === "hr_ga" || actor.role === "admin";
    if (!isOwner && !isHrOrAdmin) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda tidak memiliki izin untuk membatalkan pengajuan ini.",
      );
    }

    if (
      existing.status !== "draft" &&
      existing.status !== "waiting_lead" &&
      existing.status !== "pending_hr"
    ) {
      throw new ValidationError(
        "Pengajuan yang sudah diputuskan tidak dapat dibatalkan.",
      );
    }

    const [updated] = await tx
      .update(requests)
      .set({
        status: "cancelled",
        rejectReason: parsed.data.reason || "Dibatalkan oleh pemohon.",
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
      stepLevel: 1,
      actorId: actor.id,
      action: "cancel",
      note: parsed.data.reason || "Dibatalkan oleh pemohon.",
    });

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "HR_REQUEST_CANCELLED",
        entityType: "hr_request",
        entityId: existing.id,
        beforeData: { status: existing.status },
        afterData: { status: "cancelled" },
      },
      tx,
    );

    return updated;
  });
}