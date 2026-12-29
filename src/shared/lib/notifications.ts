import { and, desc, eq } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db";
import { notifications } from "@/db/schema";
import { getDemoNotifications, isDemoMode } from "@/shared/lib/demo";

export interface CreateNotificationInput {
  employeeId: string;
  type: string;
  title: string;
  message: string;
  targetUrl?: string | null;
}

export interface NotificationFeedItem {
  id: string;
  type: string;
  title: string;
  message: string;
  targetUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export async function createNotification(
  input: CreateNotificationInput,
  executor?: DbOrTx,
) {
  if (isDemoMode() && !executor) {
    return;
  }
  const db = executor ?? getDb();
  await db.insert(notifications).values({
    employeeId: input.employeeId,
    type: input.type,
    title: input.title,
    message: input.message,
    targetUrl: input.targetUrl ?? null,
    isRead: false,
  });
}

export async function listRecentNotifications(
  employeeId: string,
  limit = 20,
  executor?: DbOrTx,
): Promise<NotificationFeedItem[]> {
  if (isDemoMode() && !executor) {
    return getDemoNotifications(employeeId, limit);
  }

  const db = executor ?? getDb();
  const rows = await db
    .select({
      id: notifications.id,
      type: notifications.type,
      title: notifications.title,
      message: notifications.message,
      targetUrl: notifications.targetUrl,
      isRead: notifications.isRead,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .where(eq(notifications.employeeId, employeeId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    targetUrl: row.targetUrl ?? null,
    isRead: row.isRead,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function markNotificationRead(
  employeeId: string,
  notificationId: string,
  executor?: DbOrTx,
) {
  if (isDemoMode() && !executor) {
    return;
  }
  const db = executor ?? getDb();
  await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(
      and(
        eq(notifications.id, notificationId),
        eq(notifications.employeeId, employeeId),
      ),
    );
}

export async function markAllNotificationsRead(
  employeeId: string,
  executor?: DbOrTx,
) {
  if (isDemoMode() && !executor) {
    return;
  }
  const db = executor ?? getDb();
  await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(
      and(
        eq(notifications.employeeId, employeeId),
        eq(notifications.isRead, false),
      ),
    );
}
