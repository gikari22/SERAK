import { asc, desc, eq, inArray, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, type DbOrTx } from "@/db";
import {
  assets,
  departments,
  employees,
  systemSettings,
  ticketComments,
  tickets,
} from "@/db/schema";
import {
  DEFAULT_TICKET_SLA_HOURS,
  SYSTEM_SETTING_KEYS,
  type TicketSlaHoursSetting,
} from "@/shared/constants/defaults";
import {
  getDemoTicketAssigneeOptions,
  getDemoTicketDepartmentOptions,
  getDemoTickets,
  isDemoMode,
} from "@/shared/lib/demo";
import type {
  TicketAssigneeOption,
  TicketCommentItem,
  TicketDepartmentOption,
  TicketItem,
} from "@/features/tickets/types";

export interface TicketActor {
  id: string;
  role: "employee" | "lead" | "hr_ga" | "admin";
  departmentId: string;
}

export async function getTicketSlaHours(
  executor?: DbOrTx,
): Promise<TicketSlaHoursSetting> {
  if (isDemoMode() && !executor) {
    return { ...DEFAULT_TICKET_SLA_HOURS };
  }

  const db = executor ?? getDb();
  const [row] = await db
    .select({ valueJson: systemSettings.valueJson })
    .from(systemSettings)
    .where(eq(systemSettings.key, SYSTEM_SETTING_KEYS.TICKET_SLA_HOURS))
    .limit(1);

  if (!row || typeof row.valueJson !== "object" || row.valueJson === null) {
    return DEFAULT_TICKET_SLA_HOURS;
  }

  return {
    ...DEFAULT_TICKET_SLA_HOURS,
    ...(row.valueJson as Partial<TicketSlaHoursSetting>),
  };
}

export async function listTickets(
  actor: TicketActor,
  executor?: DbOrTx,
): Promise<TicketItem[]> {
  if (isDemoMode() && !executor) {
    return getDemoTickets(actor);
  }

  const db = executor ?? getDb();
  const reporterEmp = alias(employees, "ticket_reporter");
  const assigneeEmp = alias(employees, "ticket_assignee");
  const sourceDept = alias(departments, "ticket_source_dept");
  const targetDept = alias(departments, "ticket_target_dept");

  // Anti-IDOR: admin & hr_ga lihat semua; lead/employee lihat tiket yang dibuatnya, ditugaskan padanya, atau masuk ke divisinya
  const whereClause =
    actor.role === "admin" || actor.role === "hr_ga"
      ? undefined
      : actor.role === "lead"
        ? or(
            eq(tickets.reporterId, actor.id),
            eq(tickets.assigneeId, actor.id),
            eq(tickets.sourceDepartmentId, actor.departmentId),
            eq(tickets.targetDepartmentId, actor.departmentId),
          )
        : or(
            eq(tickets.reporterId, actor.id),
            eq(tickets.assigneeId, actor.id),
            eq(tickets.targetDepartmentId, actor.departmentId),
          );

  const rows = await db
    .select({
      id: tickets.id,
      ticketNo: tickets.ticketNo,
      reporterId: tickets.reporterId,
      reporterNik: reporterEmp.nik,
      reporterName: reporterEmp.fullName,
      sourceDepartmentCode: sourceDept.code,
      sourceDepartmentName: sourceDept.name,
      targetDepartmentId: tickets.targetDepartmentId,
      targetDepartmentCode: targetDept.code,
      targetDepartmentName: targetDept.name,
      assigneeId: tickets.assigneeId,
      assigneeNik: assigneeEmp.nik,
      assigneeName: assigneeEmp.fullName,
      linkedAssetId: tickets.linkedAssetId,
      linkedAssetCode: assets.code,
      linkedAssetName: assets.name,
      linkedAssetStatus: assets.status,
      linkedAssetLocation: assets.location,
      category: tickets.category,
      priority: tickets.priority,
      status: tickets.status,
      title: tickets.title,
      description: tickets.description,
      attachmentKey: tickets.attachmentKey,
      erpRefNumber: tickets.erpRefNumber,
      slaDueAt: tickets.slaDueAt,
      resolvedAt: tickets.resolvedAt,
      closedAt: tickets.closedAt,
      createdAt: tickets.createdAt,
      updatedAt: tickets.updatedAt,
    })
    .from(tickets)
    .innerJoin(reporterEmp, eq(tickets.reporterId, reporterEmp.id))
    .innerJoin(sourceDept, eq(tickets.sourceDepartmentId, sourceDept.id))
    .innerJoin(targetDept, eq(tickets.targetDepartmentId, targetDept.id))
    .leftJoin(assigneeEmp, eq(tickets.assigneeId, assigneeEmp.id))
    .leftJoin(assets, eq(tickets.linkedAssetId, assets.id))
    .where(whereClause)
    .orderBy(desc(tickets.createdAt));

  const ticketIds = rows.map((r) => r.id);
  const commentsByTicketId = new Map<string, TicketCommentItem[]>();

  if (ticketIds.length > 0) {
    const commentRows = await db
      .select({
        id: ticketComments.id,
        ticketId: ticketComments.ticketId,
        authorId: ticketComments.authorId,
        authorNik: employees.nik,
        authorName: employees.fullName,
        authorDepartmentCode: departments.code,
        body: ticketComments.body,
        attachmentKey: ticketComments.attachmentKey,
        createdAt: ticketComments.createdAt,
      })
      .from(ticketComments)
      .innerJoin(employees, eq(ticketComments.authorId, employees.id))
      .innerJoin(departments, eq(employees.departmentId, departments.id))
      .where(inArray(ticketComments.ticketId, ticketIds))
      .orderBy(asc(ticketComments.createdAt));

    for (const comment of commentRows) {
      const list = commentsByTicketId.get(comment.ticketId) ?? [];
      list.push({
        id: comment.id,
        ticketId: comment.ticketId,
        authorId: comment.authorId,
        authorNik: comment.authorNik,
        authorName: comment.authorName,
        authorDepartmentCode: comment.authorDepartmentCode,
        body: comment.body,
        attachmentFileName: comment.attachmentKey
          ? (comment.attachmentKey.split("/").pop() ?? comment.attachmentKey)
          : null,
        attachmentSizeBytes: null,
        createdAt: comment.createdAt.toISOString(),
      });
      commentsByTicketId.set(comment.ticketId, list);
    }
  }

  return rows.map((row) => ({
    id: row.id,
    ticketNo: row.ticketNo,
    reporterId: row.reporterId,
    reporterNik: row.reporterNik,
    reporterName: row.reporterName,
    sourceDepartmentCode: row.sourceDepartmentCode,
    sourceDepartmentName: row.sourceDepartmentName,
    targetDepartmentId: row.targetDepartmentId,
    targetDepartmentCode: row.targetDepartmentCode,
    targetDepartmentName: row.targetDepartmentName,
    assigneeId: row.assigneeId ?? null,
    assigneeNik: row.assigneeNik ?? null,
    assigneeName: row.assigneeName ?? null,
    linkedAssetId: row.linkedAssetId ?? null,
    linkedAsset:
      row.linkedAssetId && row.linkedAssetCode && row.linkedAssetName && row.linkedAssetStatus
        ? {
            id: row.linkedAssetId,
            assetCode: row.linkedAssetCode,
            name: row.linkedAssetName,
            status: row.linkedAssetStatus,
            location: row.linkedAssetLocation ?? null,
          }
        : null,
    category: row.category,
    priority: row.priority,
    status: row.status,
    title: row.title,
    description: row.description,
    attachmentFileName: row.attachmentKey
      ? (row.attachmentKey.split("/").pop() ?? row.attachmentKey)
      : null,
    attachmentSizeBytes: null,
    erpRefNumber: row.erpRefNumber ?? null,
    slaDueAt: row.slaDueAt.toISOString(),
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    comments: commentsByTicketId.get(row.id) ?? [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function listTicketDepartmentOptions(
  executor?: DbOrTx,
): Promise<TicketDepartmentOption[]> {
  if (isDemoMode() && !executor) {
    return getDemoTicketDepartmentOptions();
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

export async function listTicketAssigneeOptions(
  executor?: DbOrTx,
): Promise<TicketAssigneeOption[]> {
  if (isDemoMode() && !executor) {
    return getDemoTicketAssigneeOptions();
  }

  const db = executor ?? getDb();
  return db
    .select({
      id: employees.id,
      nik: employees.nik,
      fullName: employees.fullName,
      departmentCode: departments.code,
    })
    .from(employees)
    .innerJoin(departments, eq(employees.departmentId, departments.id))
    .where(eq(employees.status, "active"))
    .orderBy(asc(employees.fullName));
}