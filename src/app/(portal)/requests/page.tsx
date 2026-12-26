import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  getMyLeaveBalance,
  listHrRequests,
} from "@/features/requests/queries";
import { RequestsWorkspace } from "@/features/requests/components/requests-workspace";

export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  const actor = await requireActiveEmployee();

  const [initialRequests, leaveBalance] = await Promise.all([
    listHrRequests(actor),
    getMyLeaveBalance(actor.id),
  ]);

  return (
    <RequestsWorkspace
      actor={actor}
      initialRequests={initialRequests}
      leaveBalance={leaveBalance}
    />
  );
}