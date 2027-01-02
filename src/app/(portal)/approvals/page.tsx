import { redirect } from "next/navigation";
import { ForbiddenError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { enforcePageModuleEnabled } from "@/features/feature-flags/guard";
import {
  listApprovalDepartments,
  listApprovalQueue,
  listApproverDelegations,
  listDelegateCandidates,
} from "@/features/approvals/queries";
import { ApprovalsWorkspace } from "@/features/approvals/components/approvals-workspace";

export const dynamic = "force-dynamic";

export default async function ApprovalsPage() {
  let actor: Awaited<ReturnType<typeof requireActiveEmployee>> | null = null;
  let forbidden = false;

  try {
    actor = await requireActiveEmployee({ roles: ["lead", "hr_ga", "admin"] });
  } catch (error) {
    if (error instanceof ForbiddenError) {
      forbidden = true;
    } else {
      throw error;
    }
  }

  if (forbidden || !actor) {
    redirect("/dashboard");
  }

  await enforcePageModuleEnabled("approvals");

  const [initialItems, initialDelegations, delegateCandidates, departments] =
    await Promise.all([
      listApprovalQueue(actor),
      listApproverDelegations(actor),
      listDelegateCandidates(actor.id),
      listApprovalDepartments(),
    ]);

  return (
    <ApprovalsWorkspace
      actor={actor}
      initialItems={initialItems}
      initialDelegations={initialDelegations}
      delegateCandidates={delegateCandidates}
      departments={departments}
    />
  );
}