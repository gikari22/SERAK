"use server";

import { revalidatePath } from "next/cache";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/shared/lib/notifications";

export async function markNotificationReadAction(notificationId: string) {
  const actor = await requireActiveEmployee();
  await markNotificationRead(actor.id, notificationId);
  revalidatePath("/", "layout");
  return { ok: true as const };
}

export async function markAllNotificationsReadAction() {
  const actor = await requireActiveEmployee();
  await markAllNotificationsRead(actor.id);
  revalidatePath("/", "layout");
  return { ok: true as const };
}