"use server";

import { revalidatePath } from "next/cache";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import type {
  AddTicketCommentInput,
  CreateTicketInput,
  UpdateTicketInput,
} from "@/features/tickets/schemas";
import {
  addTicketComment,
  createTicket,
  updateTicket,
} from "@/features/tickets/service";

export type TicketActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export async function createTicketAction(
  input: CreateTicketInput,
): Promise<TicketActionResult<{ id: string; ticketNo: string; status: string }>> {
  try {
    const actor = await requireActiveEmployee();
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
): Promise<TicketActionResult<{ id: string; ticketNo: string; status: string }>> {
  try {
    const actor = await requireActiveEmployee();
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