import { and, desc, eq, inArray, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, type DbOrTx } from "@/db";
import {
  departments,
  employees,
  leaveBalances,
  requestApprovals,
  requests,
  systemSettings,
} from "@/db/schema";
import {
  DEFAULT_HR_COMPENSATION_POLICY,
  SYSTEM_SETTING_KEYS,
  type HrCompensationPolicySetting,
} from "@/shared/constants/defaults";
import {
  getDemoHrRequests,
  getDemoLeaveBalance,
  getDemoRequestActorProfile,
  getDemoTeamLeaveCalendar,
  isDemoMode,
} from "@/shared/lib/demo";
import {
  calculateAnnualLeaveEntitlement,
  normalizeHrCompensationPolicy,
} from "@/shared/lib/hr-rules";
import type {
  HrRequestItem,
  LeaveBalanceSummary,
  LeavePayload,
  RequestActorProfile,
  RequestApprovalRecord,
  RequestPayload,
  TeamLeaveCalendarItem,
} from "@/features/requests/types";

export interface RequestActor {
  id: string;
  role: "employee" | "lead" | "hr_ga" | "admin";
  departmentId: string;
}

const ROLE_LABELS: Record<string, string> = {
  employee: "Karyawan",
  lead: "Supervisor / Lead",
  hr_ga: "HR & GA",
  admin: "Admin Sistem",
};

export async function getHrCompensationPolicy(
  executor?: DbOrTx,
): Promise<HrCompensationPolicySetting> {
  if (isDemoMode() && !executor) {
    return normalizeHrCompensationPolicy(DEFAULT_HR_COMPENSATION_POLICY);
  }

  const db = executor ?? getDb();
  const [row] = await db
    .select({ valueJson: systemSettings.valueJson })
    .from(systemSettings)
    .where(eq(systemSettings.key, SYSTEM_SETTING_KEYS.HR_COMPENSATION_POLICY))
    .limit(1);

  if (!row || typeof row.valueJson !== "object" || row.valueJson === null) {
    return normalizeHrCompensationPolicy(DEFAULT_HR_COMPENSATION_POLICY);
  }

  return normalizeHrCompensationPolicy(
    row.valueJson as Partial<HrCompensationPolicySetting>,
  );
}

export async function getRequestActorProfile(
  employeeId: string,
  executor?: DbOrTx,
): Promise<RequestActorProfile> {
  if (isDemoMode() && !executor) {
    return getDemoRequestActorProfile(employeeId);
  }

  const db = executor ?? getDb();
  const [row] = await db
    .select({
      id: employees.id,
      nik: employees.nik,
      fullName: employees.fullName,
      departmentName: departments.name,
      contractType: employees.contractType,
      currentJoinDate: employees.currentJoinDate,
    })
    .from(employees)
    .innerJoin(departments, eq(departments.id, employees.departmentId))
    .where(eq(employees.id, employeeId))
    .limit(1);

  if (!row) {
    return {
      id: employeeId,
      nik: "-",
      fullName: "-",
      departmentName: "-",
      contractType: "pkwt",
      currentJoinDate: new Date().toISOString().slice(0, 10),
    };
  }

  return row;
}

export async function getMyLeaveBalance(
  employeeId: string,
  year: number = new Date().getUTCFullYear(),
  executor?: DbOrTx,
): Promise<LeaveBalanceSummary> {
  if (isDemoMode() && !executor) {
    return getDemoLeaveBalance(employeeId, year);
  }

  const db = executor ?? getDb();
  const [emp] = await db
    .select({
      contractType: employees.contractType,
      currentJoinDate: employees.currentJoinDate,
    })
    .from(employees)
    .where(eq(employees.id, employeeId))
    .limit(1);

  const [balanceRow] = await db
    .select({
      quotaDays: leaveBalances.quotaDays,
      usedDays: leaveBalances.usedDays,
    })
    .from(leaveBalances)
    .where(
      and(
        eq(leaveBalances.employeeId, employeeId),
        eq(leaveBalances.year, year),
        eq(leaveBalances.leaveType, "tahunan"),
      ),
    )
    .limit(1);

  let quotaDays = balanceRow ? Number(balanceRow.quotaDays) : 0;
  const usedDays = balanceRow ? Number(balanceRow.usedDays) : 0;

  if (!balanceRow && emp) {
    const policy = await getHrCompensationPolicy(db);
    const todayIso = new Date().toISOString().slice(0, 10);
    const entitlement = calculateAnnualLeaveEntitlement(
      emp.contractType,
      emp.currentJoinDate,
      todayIso,
      policy,
    );
    quotaDays = entitlement.quotaDays;
  }

  // Hitung hari cuti tahunan yang sedang pending approval di tahun berjalan
  const pendingRows = await db
    .select({ payload: requests.payload })
    .from(requests)
    .where(
      and(
        eq(requests.requesterId, employeeId),
        eq(requests.type, "leave"),
        inArray(requests.status, ["waiting_lead", "pending_hr"]),
      ),
    );

  let pendingDays = 0;
  for (const row of pendingRows) {
    const payload = row.payload as Partial<LeavePayload>;
    if (
      payload.kind === "leave" &&
      payload.leaveSubtype === "tahunan" &&
      typeof payload.startDate === "string" &&
      payload.startDate.startsWith(String(year)) &&
      typeof payload.durationDays === "number"
    ) {
      pendingDays += payload.durationDays;
    }
  }

  return {
    year,
    leaveType: "tahunan",
    quotaDays,
    usedDays,
    pendingDays,
    remainingDays: Math.max(0, quotaDays - usedDays - pendingDays),
  };
}

export async function listHrRequests(
  actor: RequestActor,
  executor?: DbOrTx,
): Promise<HrRequestItem[]> {
  if (isDemoMode() && !executor) {
    return getDemoHrRequests(actor);
  }

  const db = executor ?? getDb();
  const requesterEmp = alias(employees, "requester_emp");
  const leadEmp = alias(employees, "lead_emp");

  const whereClause =
    actor.role === "employee"
      ? eq(requests.requesterId, actor.id)
      : actor.role === "lead"
        ? or(
            eq(requests.requesterId, actor.id),
            eq(requests.currentLeadId, actor.id),
          )
        : undefined;

  const rows = await db
    .select({
      id: requests.id,
      requestNo: requests.requestNo,
      type: requests.type,
      requesterId: requests.requesterId,
      requesterNik: requesterEmp.nik,
      requesterName: requesterEmp.fullName,
      departmentId: requests.departmentId,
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
      updatedAt: requests.updatedAt,
    })
    .from(requests)
    .innerJoin(requesterEmp, eq(requests.requesterId, requesterEmp.id))
    .innerJoin(departments, eq(requests.departmentId, departments.id))
    .leftJoin(leadEmp, eq(requests.currentLeadId, leadEmp.id))
    .where(whereClause)
    .orderBy(desc(requests.createdAt));

  const requestIds = rows.map((r) => r.id);
  const approvalsByRequestId = new Map<string, RequestApprovalRecord[]>();

  if (requestIds.length > 0) {
    const approvalRows = await db
      .select({
        id: requestApprovals.id,
        requestId: requestApprovals.requestId,
        stepLevel: requestApprovals.stepLevel,
        action: requestApprovals.action,
        note: requestApprovals.note,
        createdAt: requestApprovals.createdAt,
        actorName: employees.fullName,
        actorRole: employees.role,
      })
      .from(requestApprovals)
      .leftJoin(employees, eq(requestApprovals.actorId, employees.id))
      .where(inArray(requestApprovals.requestId, requestIds))
      .orderBy(requestApprovals.createdAt);

    for (const appr of approvalRows) {
      const list = approvalsByRequestId.get(appr.requestId) ?? [];
      list.push({
        id: appr.id,
        stepLevel: (appr.stepLevel === 2 ? 2 : 1) as 1 | 2,
        actorName: appr.actorName ?? "Sistem SERAK",
        actorRoleLabel: appr.actorRole
          ? (ROLE_LABELS[appr.actorRole] ?? appr.actorRole)
          : "Otomatis",
        action: appr.action as RequestApprovalRecord["action"],
        note: appr.note,
        createdAt: appr.createdAt.toISOString(),
      });
      approvalsByRequestId.set(appr.requestId, list);
    }
  }

  const nowMs = Date.now();

  return rows.map((row) => ({
    id: row.id,
    requestNo: row.requestNo,
    type: row.type,
    requesterId: row.requesterId,
    requesterNik: row.requesterNik,
    requesterName: row.requesterName,
    departmentId: row.departmentId,
    departmentName: row.departmentName,
    currentLeadName: row.currentLeadName ?? null,
    status: row.status,
    submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
    leadWarningAt: row.leadWarningAt ? row.leadWarningAt.toISOString() : null,
    leadDeadlineAt: row.leadDeadlineAt
      ? row.leadDeadlineAt.toISOString()
      : null,
    isNearDeadline:
      row.status === "waiting_lead" &&
      row.leadWarningAt !== null &&
      nowMs >= row.leadWarningAt.getTime(),
    escalatedFromLead: row.escalatedFromLead,
    escalatedAt: row.escalatedAt ? row.escalatedAt.toISOString() : null,
    payload: row.payload as RequestPayload,
    attachmentFileName: row.attachmentKey
      ? (row.attachmentKey.split("/").pop() ?? row.attachmentKey)
      : null,
    attachmentSizeBytes: null,
    rejectReason: row.rejectReason,
    approvalHistory: approvalsByRequestId.get(row.id) ?? [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function listTeamLeaveCalendar(
  actor: RequestActor,
  executor?: DbOrTx,
): Promise<TeamLeaveCalendarItem[]> {
  if (isDemoMode() && !executor) {
    return getDemoTeamLeaveCalendar(actor);
  }

  const db = executor ?? getDb();
  const deptFilter =
    actor.role === "admin" || actor.role === "hr_ga"
      ? undefined
      : eq(requests.departmentId, actor.departmentId);

  const rows = await db
    .select({
      id: requests.id,
      employeeNik: employees.nik,
      employeeName: employees.fullName,
      departmentName: departments.name,
      payload: requests.payload,
      status: requests.status,
    })
    .from(requests)
    .innerJoin(employees, eq(requests.requesterId, employees.id))
    .innerJoin(departments, eq(requests.departmentId, departments.id))
    .where(
      and(
        eq(requests.type, "leave"),
        inArray(requests.status, ["approved", "pending_hr", "waiting_lead"]),
        deptFilter,
      ),
    )
    .orderBy(desc(requests.createdAt));

  return rows.map((row) => {
    const payload = row.payload as LeavePayload;
    return {
      id: row.id,
      employeeNik: row.employeeNik,
      employeeName: row.employeeName,
      jobTitle: row.departmentName,
      departmentName: row.departmentName,
      leaveSubtype: payload.leaveSubtype ?? "tahunan",
      startDate: payload.startDate ?? "",
      endDate: payload.endDate ?? "",
      durationDays: Number(payload.durationDays ?? 0),
      status: row.status as TeamLeaveCalendarItem["status"],
    };
  });
}
