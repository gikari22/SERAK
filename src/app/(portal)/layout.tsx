import type { ReactNode } from "react";
import { and, count, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import {
  getDemoNotifications,
  getDemoUnreadNotificationCount,
  isDemoMode,
} from "@/shared/lib/demo";
import { AuthError, ForbiddenError } from "@/shared/lib/errors";
import {
  listRecentNotifications,
  type NotificationFeedItem,
} from "@/shared/lib/notifications";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { PortalShell } from "@/shared/ui";
import { LogoutButton } from "@/features/auth/components/logout-button";

export const dynamic = "force-dynamic";

export default async function PortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  let actor: Awaited<ReturnType<typeof requireActiveEmployee>> | null = null;
  let redirectTarget: string | null = null;

  try {
    actor = await requireActiveEmployee();
  } catch (error) {
    if (
      error instanceof ForbiddenError &&
      error.code === "PASSWORD_CHANGE_REQUIRED"
    ) {
      redirectTarget = "/change-password";
    } else if (error instanceof AuthError) {
      redirectTarget = "/login";
    } else {
      throw error;
    }
  }

  if (redirectTarget || !actor) {
    redirect(redirectTarget ?? "/login");
  }

  let unreadNotificationCount = 0;
  let recentNotifications: NotificationFeedItem[] = [];

  if (isDemoMode()) {
    unreadNotificationCount = getDemoUnreadNotificationCount(actor.id);
    recentNotifications = getDemoNotifications(actor.id, 20);
  } else {
    const [[unreadRow], loadedNotifications] = await Promise.all([
      getDb()
        .select({ total: count() })
        .from(notifications)
        .where(
          and(
            eq(notifications.employeeId, actor.id),
            eq(notifications.isRead, false),
          ),
        ),
      listRecentNotifications(actor.id, 20),
    ]);
    unreadNotificationCount = Number(unreadRow?.total ?? 0);
    recentNotifications = loadedNotifications;
  }

  return (
    <PortalShell
      employee={actor}
      unreadNotificationCount={unreadNotificationCount}
      initialNotifications={recentNotifications}
      logoutSlot={<LogoutButton />}
      mobileLogoutSlot={<LogoutButton compact />}
    >
      {children}
    </PortalShell>
  );
}
