"use server";

import { revalidatePath } from "next/cache";
import {
  DEMO_DEPARTMENTS,
  DEMO_SIMULATED_ACTION_MESSAGE,
  DEMO_TICKETS,
  isDemoMode,
} from "@/shared/lib/demo";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import {
  requireActiveEmployee,
  type ActiveEmployeeSession,
} from "@/shared/lib/rbac";
import { requireModuleEnabled } from "@/features/feature-flags/guard";
import {
  addTicketCommentSchema,
  createTicketSchema,
  updateTicketSchema,
  type AddTicketCommentInput,
  type CreateTicketInput,
  type UpdateTicketInput,
} from "@/features/tickets/schemas";
import {
  addTicketComment,
  createTicket,
  updateTicket,
} from "@/features/tickets/service";

export type TicketActionResult<T = unknown> =
  | { ok: true; message?: string; data: T }
  | { ok: false; error: string };

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function canAccessDemoTicket(
  actor: ActiveEmployeeSession,
  ticket: (typeof DEMO_TICKETS)[number],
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

export async function createTicketAction(
  input: CreateTicketInput,
): Promise<
  TicketActionResult<{ id: string; ticketNo: string; status: string }>
> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("tickets");
    if (isDemoMode()) {
      const parsed = createTicketSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data tiket tidak valid.",
        );
      }
      const targetDept = DEMO_DEPARTMENTS.find(
        (d) => d.id === parsed.data.targetDepartmentId && d.isActive,
      );
      if (!targetDept) {
        throw new ValidationError(
          "Departemen tujuan tidak ditemukan atau nonaktif.",
        );
      }
      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: {
          id: "00000000-0000-4000-8000-000000009903",
          ticketNo: "TKT/2026/DEMO",
          status: "open",
        },
      };
    }

    const created = await createTicket(actor, input);
    revalidatePath("/tickets");
    return { ok: true, data: created };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal membuat tiket baru."),
    };
  }
}

export async function updateTicketAction(
  input: UpdateTicketInput,
): Promise<
  TicketActionResult<{ id: string; ticketNo: string; status: string }>
> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("tickets");
    if (isDemoMode()) {
      const parsed = updateTicketSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ??
            "Data pembaruan tiket tidak valid.",
        );
      }
      const existing = DEMO_TICKETS.find(
        (t) => t.id === parsed.data.ticketId,
      );
      if (existing && !canAccessDemoTicket(actor, existing)) {
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda tidak memiliki izin memperbarui tiket ini.",
        );
      }
      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: {
          id: parsed.data.ticketId,
          ticketNo: existing?.ticketNo ?? "TKT/2026/DEMO",
          status: parsed.data.status ?? existing?.status ?? "in_progress",
        },
      };
    }

    const updated = await updateTicket(actor, input);
    if (!updated) {
      return { ok: false, error: "Gagal memperbarui tiket." };
    }
    revalidatePath("/tickets");
    return { ok: true, data: updated };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal memperbarui tiket."),
    };
  }
}

export async function addTicketCommentAction(
  input: AddTicketCommentInput,
): Promise<TicketActionResult<{ id: string; ticketNo: string }>> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("tickets");
    if (isDemoMode()) {
      const parsed = addTicketCommentSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Komentar tidak valid.",
        );
      }
      const existing = DEMO_TICKETS.find(
        (t) => t.id === parsed.data.ticketId,
      );
      if (existing && !canAccessDemoTicket(actor, existing)) {
        throw new ForbiddenError(
          "FORBIDDEN",
          "Anda tidak memiliki izin mengomentari tiket ini.",
        );
      }
      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
        data: {
          id: "00000000-0000-4000-8000-000000009904",
          ticketNo: existing?.ticketNo ?? "TKT/2026/DEMO",
        },
      };
    }

    const created = await addTicketComment(actor, input);
    revalidatePath("/tickets");
    return { ok: true, data: created };
  } catch (error) {
    return {
      ok: false,
      error: getErrorMessage(error, "Gagal mengirim komentar tiket."),
    };
  }
}
