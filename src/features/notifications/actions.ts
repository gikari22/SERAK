"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { DEMO_SIMULATED_ACTION_MESSAGE, isDemoMode } from "@/shared/lib/demo";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/shared/lib/notifications";
import { requireActiveEmployee } from "@/shared/lib/rbac";

const notificationIdSchema = z
  .string()
  .trim()
  .min(1, "ID notifikasi wajib diisi");

export type NotificationActionResult =
  | { ok: true; message?: string }
  | { ok: false; error: string };

export async function markNotificationReadAction(
  notificationId: string,
): Promise<NotificationActionResult> {
  const actor = await requireActiveEmployee();
  const parsed = notificationIdSchema.safeParse(notificationId);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ID notifikasi tidak valid",
    };
  }

  if (isDemoMode()) {
    return {
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    };
  }

  await markNotificationRead(actor.id, parsed.data);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markAllNotificationsReadAction(): Promise<NotificationActionResult> {
  const actor = await requireActiveEmployee();
  if (isDemoMode()) {
    return {
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    };
  }

  await markAllNotificationsRead(actor.id);
  revalidatePath("/", "layout");
  return { ok: true };
}
