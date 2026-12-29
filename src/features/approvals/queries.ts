import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, type DbOrTx } from "@/db";
import {
  approverDelegations,
  departments,
  employees,
  requestApprovals,
  requests,
} from "@/db/schema";
import {
  getDemoApprovalDepartments,
  getDemoApprovalQueue,
  getDemoApproverDelegations,
  getDemoDelegateCandidates,
  isDemoMode,
} from "@/shared/lib/demo";
import { formatDateWib } from "@/shared/lib/format";
import {
  ATTENDANCE_ISSUE_LABELS,
  LEAVE_SUBTYPE_LABELS,
  PERMIT_CATEGORY_LABELS,
} from "@/features/requests/mock-data";
import type { RequestPayload } from "@/features/requests/types";
import type {
  ApprovalQueueItem,
  ApproverDelegationRecord,
  DelegateCandidate,
} from "@/features/approvals/types";

export interface ApprovalActor {
  id: string;
  role: "employee" | "lead" | "hr_ga" | "admin";
  departmentId: string;
}

const ROLE_LABELS: Record<string, string> = {
  lead: "Supervisor / Lead",
  hr_ga: "HR & GA",
  admin: "Admin Sistem",
  employee: "Karyawan",
};

function summarizeRequestPayload(payload: RequestPayload): {
  summaryTitle: string;
  scheduleMono: string;
  detailText: string;
} {
  switch (payload.kind) {
    case "leave":
      return {
        summaryTitle: LEAVE_SUBTYPE_LABELS[payload.leaveSubtype] ?? "Cuti",
        scheduleMono: `${formatDateWib(payload.startDate)} – ${formatDateWib(payload.endDate)} (${payload.durationDays}h)`,
        detailText: payload.reason,
      };
    case "permit":
      return {
        summaryTitle: PERMIT_CATEGORY_LABELS[payload.permitCategory] ?? "Izin",
        scheduleMono: `${formatDateWib(payload.date)} · ${payload.startTime}–${payload.endTime}`,
        detailText: payload.reason,
      };
    case "overtime":
      return {
        summaryTitle: `SPL ${payload.mode === "rencana" ? "Rencana" : "Aktual"}`,
        scheduleMono: `${formatDateWib(payload.date)} · ${payload.durationHours} jam`,
        detailText: payload.workDescription,
      };
    case "attendance_fix":
      return {
        summaryTitle:
          ATTENDANCE_ISSUE_LABELS[payload.issueCategory] ?? "Koreksi Absen",
        scheduleMono: `${formatDateWib(payload.date)} · ${payload.expectedClockIn}–${payload.expectedClockOut}`,
        detailText: payload.reason,
      };
  }
}

export async function listApprovalQueue(
  actor: ApprovalActor,
  executor?: DbOrTx,
): Promise<ApprovalQueueItem[]> {
  if (isDemoMode() && !executor) {
    return getDemoApprovalQueue(actor);
  }

  const db = executor ?? getDb();
  const requesterEmp = alias(employees, "requester_emp");
  const leadEmp = alias(employees, "lead_emp");

  // Anti-IDOR: Lead hanya melihat pengajuan yang diarahkan ke dirinya; HR/Admin melihat semua (non-draft)
  const visibleStatuses = [
    "waiting_lead",
    "pending_hr",
    "approved",
    "rejected",
  ] as const;

  const whereClause =
    actor.role === "lead"
      ? and(
          inArray(requests.status, visibleStatuses),
          eq(requests.currentLeadId, actor.id),
        )
      : inArray(requests.status, visibleStatuses);

  const rows = await db
    .select({
      id: requests.id,
      requestNo: requests.requestNo,
      type: requests.type,
      requesterId: requests.requesterId,
      requesterNik: requesterEmp.nik,
      requesterName: requesterEmp.fullName,
      departmentCode: departments.code,
      departmentName: departments.name,
      currentLeadName: leadEmp.fullName,
      status: requests.status,
      submittedAt: requests.submittedAt,
      leadWarningAt: requests.leadWarningAt,
      leadDeadlineAt: requests.leadDeadlineAt,
      escalatedFromLead: requests.escalatedFromLead,
      escalatedAt: requests.escalatedAt,
      payload: requests.payload,
      attachmentKey: requests.attachmentKey,
      rejectReason: requests.rejectReason,
      createdAt: requests.createdAt,
    })
    .from(requests)
    .innerJoin(requesterEmp, eq(requests.requesterId, requesterEmp.id))
    .innerJoin(departments, eq(requests.departmentId, departments.id))
    .leftJoin(leadEmp, eq(requests.currentLeadId, leadEmp.id))
    .where(whereClause)
    .orderBy(desc(requests.createdAt));

  const requestIds = rows.map((r) => r.id);
  const lastDecisionByRequest = new Map<
    string,
    { actorName: string; createdAt: string; note: string | null }
  >();

  if (requestIds.length > 0) {
    const decisionRows = await db
      .select({
        requestId: requestApprovals.requestId,
        action: requestApprovals.action,
        note: requestApprovals.note,
        createdAt: requestApprovals.createdAt,
        actorName: employees.fullName,
      })
      .from(requestApprovals)
      .leftJoin(employees, eq(requestApprovals.actorId, employees.id))
      .where(
        and(
          inArray(requestApprovals.requestId, requestIds),
          inArray(requestApprovals.action, ["approve", "reject", "escalate"]),
        ),
      )
      .orderBy(desc(requestApprovals.createdAt));

    for (const dec of decisionRows) {
      if (!lastDecisionByRequest.has(dec.requestId)) {
        lastDecisionByRequest.set(dec.requestId, {
          actorName: dec.actorName ?? "Sistem SERAK",
          createdAt: dec.createdAt.toISOString(),
          note: dec.note,
        });
      }
    }
  }

  const nowMs = Date.now();

  return rows.map((row) => {
    const summary = summarizeRequestPayload(row.payload as RequestPayload);
    const lastDec = lastDecisionByRequest.get(row.id);

    return {
      id: row.id,
      requestNo: row.requestNo,
      type: row.type,
      requesterId: row.requesterId,
      requesterNik: row.requesterNik,
      requesterName: row.requesterName,
      departmentCode: row.departmentCode,
      departmentName: row.departmentName,
      currentLeadName: row.currentLeadName ?? null,
      status: row.status,
      stepLevel: row.status === "waiting_lead" ? 1 : 2,
      submittedAt: (row.submittedAt ?? row.createdAt).toISOString(),
      leadWarningAt: (row.leadWarningAt ?? row.createdAt).toISOString(),
      leadDeadlineAt: (row.leadDeadlineAt ?? row.createdAt).toISOString(),
      isNearDeadline:
        row.status === "waiting_lead" &&
        row.leadWarningAt !== null &&
        nowMs >= row.leadWarningAt.getTime(),
      escalatedFromLead: row.escalatedFromLead,
      escalatedAt: row.escalatedAt ? row.escalatedAt.toISOString() : null,
      summaryTitle: summary.summaryTitle,
      scheduleMono: summary.scheduleMono,
      detailText: summary.detailText,
      attachmentFileName: row.attachmentKey
        ? (row.attachmentKey.split("/").pop() ?? row.attachmentKey)
        : null,
      rejectReason: row.rejectReason,
      lastDecisionBy: lastDec?.actorName ?? null,
      lastDecisionAt: lastDec?.createdAt ?? null,
      lastDecisionNote: lastDec?.note ?? null,
    };
  });
}

export async function listApproverDelegations(
  actor: ApprovalActor,
  executor?: DbOrTx,
): Promise<ApproverDelegationRecord[]> {
  if (isDemoMode() && !executor) {
    return getDemoApproverDelegations(actor);
  }

  const db = executor ?? getDb();
  const leadEmp = alias(employees, "del_lead_emp");
  const delegateEmp = alias(employees, "del_target_emp");

  const whereClause =
    actor.role === "lead"
      ? eq(approverDelegations.leadId, actor.id)
      : undefined;

  const rows = await db
    .select({
      id: approverDelegations.id,
      leadId: approverDelegations.leadId,
      leadNik: leadEmp.nik,
      leadName: leadEmp.fullName,
      delegateId: approverDelegations.delegateId,
      delegateNik: delegateEmp.nik,
      delegateName: delegateEmp.fullName,
      departmentName: departments.name,
      departmentCode: departments.code,
      startDate: approverDelegations.startDate,
      endDate: approverDelegations.endDate,
      isActive: approverDelegations.isActive,
      createdAt: approverDelegations.createdAt,
    })
    .from(approverDelegations)
    .innerJoin(leadEmp, eq(approverDelegations.leadId, leadEmp.id))
    .innerJoin(delegateEmp, eq(approverDelegations.delegateId, delegateEmp.id))
    .innerJoin(departments, eq(delegateEmp.departmentId, departments.id))
    .where(whereClause)
    .orderBy(desc(approverDelegations.createdAt));

  return rows.map((row) => ({
    id: row.id,
    leadId: row.leadId,
    leadNik: row.leadNik,
    leadName: row.leadName,
    delegateId: row.delegateId,
    delegateNik: row.delegateNik,
    delegateName: row.delegateName,
    departmentName: `${row.departmentName} (${row.departmentCode})`,
    startDate: row.startDate,
    endDate: row.endDate,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function listDelegateCandidates(
  actorId: string,
  executor?: DbOrTx,
): Promise<DelegateCandidate[]> {
  if (isDemoMode() && !executor) {
    return getDemoDelegateCandidates(actorId);
  }

  const db = executor ?? getDb();
  const rows = await db
    .select({
      id: employees.id,
      nik: employees.nik,
      fullName: employees.fullName,
      role: employees.role,
      departmentCode: departments.code,
      departmentName: departments.name,
    })
    .from(employees)
    .innerJoin(departments, eq(employees.departmentId, departments.id))
    .where(
      and(
        eq(employees.status, "active"),
        ne(employees.id, actorId),
        inArray(employees.role, ["lead", "hr_ga", "admin"]),
      ),
    )
    .orderBy(asc(employees.fullName));

  return rows.map((row) => ({
    id: row.id,
    nik: row.nik,
    fullName: row.fullName,
    departmentCode: row.departmentCode,
    departmentName: row.departmentName,
    roleLabel: ROLE_LABELS[row.role] ?? row.role,
  }));
}

export async function listApprovalDepartments(
  executor?: DbOrTx,
): Promise<Array<{ code: string; name: string }>> {
  if (isDemoMode() && !executor) {
    return getDemoApprovalDepartments();
  }

  const db = executor ?? getDb();
  return db
    .select({ code: departments.code, name: departments.name })
    .from(departments)
    .where(eq(departments.isActive, true))
    .orderBy(asc(departments.code));
}