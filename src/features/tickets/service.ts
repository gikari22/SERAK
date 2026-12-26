import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { departments, employees, ticketComments, tickets } from "@/db/schema";
import { logAudit } from "@/shared/lib/audit";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import { nextDocNumber } from "@/shared/lib/sequences";
import {
  getTicketSlaHours,
  type TicketActor,
} from "@/features/tickets/queries";
import {
  addTicketCommentSchema,
  createTicketSchema,
  updateTicketSchema,
  type AddTicketCommentInput,
  type CreateTicketInput,
  type UpdateTicketInput,
} from "@/features/tickets/schemas";

function canAccessTicket(
  actor: TicketActor,
  ticket: {
    reporterId: string;
    assigneeId: string | null;
    sourceDepartmentId: string;
    targetDepartmentId: string;
  },
): boolean {
  if (actor.role === "admin" || actor.role === "hr_ga") {
    return true;
  }
  return (
    ticket.reporterId === actor.id ||
    ticket.assigneeId === actor.id ||
    ticket.sourceDepartmentId === actor.departmentId ||
    ticket.targetDepartmentId === actor.departmentId
  );
}

export async function createTicket(
  actor: TicketActor,
  rawInput: CreateTicketInput,
) {
  const parsed = createTicketSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data tiket tidak valid.",
    );
  }

  const data = parsed.data;
  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [targetDept] = await tx
      .select({ id: departments.id, isActive: departments.isActive })
      .from(departments)
      .where(eq(departments.id, data.targetDepartmentId))
      .limit(1);

    if (!targetDept || !targetDept.isActive) {
      throw new ValidationError("Departemen tujuan tidak ditemukan atau nonaktif.");
    }

    const slaHours = await getTicketSlaHours(tx);
    const hoursForPriority = slaHours[data.priority];
    const slaDueAt = new Date(now.getTime() + hoursForPriority * 3_600_000);
    const ticketNo = await nextDocNumber("TKT", { executor: tx });

    const [created] = await tx
      .insert(tickets)
      .values({
        ticketNo,
        reporterId: actor.id,
        sourceDepartmentId: actor.departmentId,
        targetDepartmentId: data.targetDepartmentId,
        category: data.category,
        priority: data.priority,
        status: "open",
        title: data.title,
        description: data.description,
        erpRefNumber: data.erpRefNumber?.trim() || null,
        slaDueAt,
      })
      .returning({
        id: tickets.id,
        ticketNo: tickets.ticketNo,
        status: tickets.status,
      });

    if (!created) {
      throw new Error("Gagal membuat tiket baru.");
    }

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "TICKET_CREATED",
        entityType: "ticket",
        entityId: created.id,
        afterData: {
          ticketNo: created.ticketNo,
          priority: data.priority,
          targetDepartmentId: data.targetDepartmentId,
        },
      },
      tx,
    );

    return created;
  });
}

export async function updateTicket(
  actor: TicketActor,
  rawInput: UpdateTicketInput,
) {
  const parsed = updateTicketSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data pembaruan tiket tidak valid.",
    );
  }

  const data = parsed.data;
  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, data.ticketId))
      .limit(1);

    if (!existing) {
      throw new ValidationError("Tiket tidak ditemukan.");
    }

    if (!canAccessTicket(actor, existing)) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda tidak memiliki izin memperbarui tiket ini.",
      );
    }

    if (data.assigneeId) {
      const [assignee] = await tx
        .select({ id: employees.id, status: employees.status })
        .from(employees)
        .where(eq(employees.id, data.assigneeId))
        .limit(1);

      if (!assignee || assignee.status !== "active") {
        throw new ValidationError("PIC tidak ditemukan atau sudah tidak aktif.");
      }
    }

    const nextStatus = data.status ?? existing.status;
    let nextResolvedAt = existing.resolvedAt;
    let nextClosedAt = existing.closedAt;

    if (nextStatus === "resolved" && !existing.resolvedAt) {
      nextResolvedAt = now;
    } else if (nextStatus === "open" || nextStatus === "in_progress") {
      nextResolvedAt = null;
      nextClosedAt = null;
    }

    if (nextStatus === "closed" && !existing.closedAt) {
      nextClosedAt = now;
      if (!nextResolvedAt) {
        nextResolvedAt = now;
      }
    }

    const [updated] = await tx
      .update(tickets)
      .set({
        status: nextStatus,
        assigneeId:
          data.assigneeId !== undefined ? data.assigneeId : existing.assigneeId,
        erpRefNumber:
          data.erpRefNumber !== undefined
            ? data.erpRefNumber?.trim() || null
            : existing.erpRefNumber,
        resolvedAt: nextResolvedAt,
        closedAt: nextClosedAt,
        updatedAt: now,
      })
      .where(eq(tickets.id, existing.id))
      .returning({
        id: tickets.id,
        ticketNo: tickets.ticketNo,
        status: tickets.status,
      });

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "TICKET_UPDATED",
        entityType: "ticket",
        entityId: existing.id,
        beforeData: {
          status: existing.status,
          assigneeId: existing.assigneeId,
          erpRefNumber: existing.erpRefNumber,
        },
        afterData: {
          status: nextStatus,
          assigneeId:
            data.assigneeId !== undefined
              ? data.assigneeId
              : existing.assigneeId,
          erpRefNumber:
            data.erpRefNumber !== undefined
              ? data.erpRefNumber?.trim() || null
              : existing.erpRefNumber,
        },
      },
      tx,
    );

    return updated;
  });
}

export async function addTicketComment(
  actor: TicketActor,
  rawInput: AddTicketCommentInput,
) {
  const parsed = addTicketCommentSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Komentar tidak valid.",
    );
  }

  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, parsed.data.ticketId))
      .limit(1);

    if (!existing) {
      throw new ValidationError("Tiket tidak ditemukan.");
    }

    if (!canAccessTicket(actor, existing)) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda tidak memiliki izin mengomentari tiket ini.",
      );
    }

    const [created] = await tx
      .insert(ticketComments)
      .values({
        ticketId: existing.id,
        authorId: actor.id,
        body: parsed.data.body,
        attachmentKey: null,
      })
      .returning({ id: ticketComments.id });

    await tx
      .update(tickets)
      .set({ updatedAt: now })
      .where(eq(tickets.id, existing.id));

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "TICKET_COMMENT_ADDED",
        entityType: "ticket",
        entityId: existing.id,
        afterData: { commentId: created?.id ?? null },
      },
      tx,
    );

    return { id: created?.id ?? "", ticketNo: existing.ticketNo };
  });
}