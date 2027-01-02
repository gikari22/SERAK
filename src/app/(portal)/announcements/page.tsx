import { requireActiveEmployee } from "@/shared/lib/rbac";
import { enforcePageModuleEnabled } from "@/features/feature-flags/guard";
import { canManageAnnouncements } from "@/features/announcements/helpers";
import {
  listAnnouncementDepartments,
  listAnnouncementsForActor,
} from "@/features/announcements/queries";
import { AnnouncementsWorkspace } from "@/features/announcements/components/announcements-workspace";

export const dynamic = "force-dynamic";

export default async function AnnouncementsPage() {
  const actor = await requireActiveEmployee();
  await enforcePageModuleEnabled("announcements");
  const [items, departments] = await Promise.all([
    listAnnouncementsForActor(actor),
    listAnnouncementDepartments(),
  ]);

  return (
    <AnnouncementsWorkspace
      actor={actor}
      initialItems={items}
      departments={departments}
      canManage={canManageAnnouncements(actor.role)}
    />
  );
}
