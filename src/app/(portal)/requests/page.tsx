import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  getHrCompensationPolicy,
  getMyLeaveBalance,
  getRequestActorProfile,
  listHrRequests,
} from "@/features/requests/queries";
import { RequestsWorkspace } from "@/features/requests/components/requests-workspace";

export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  const actor = await requireActiveEmployee();

  const [initialRequests, leaveBalance, actorProfile, hrPolicy] =
    await Promise.all([
      listHrRequests(actor),
      getMyLeaveBalance(actor.id),
      getRequestActorProfile(actor.id),
      getHrCompensationPolicy(),
    ]);

  return (
    <RequestsWorkspace
      actor={actor}
      actorProfile={actorProfile}
      hrPolicy={hrPolicy}
      initialRequests={initialRequests}
      leaveBalance={leaveBalance}
    />
  );
}