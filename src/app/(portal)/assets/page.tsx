import { AssetsWorkspace } from "@/features/assets/components/assets-workspace";
import {
  listAssetCatalog,
  listAssetCategories,
  listAssetLoans,
} from "@/features/assets/queries";
import {
  listActiveApproverCandidates,
  listActiveDepartments,
} from "@/features/employees/queries";
import { getGlobalAssetLoanPolicy } from "@/features/settings/queries";
import { getSubscriptionsWorkspace } from "@/features/subscriptions/queries";
import { enforcePageModuleEnabled } from "@/features/feature-flags/guard";
import { requireActiveEmployee } from "@/shared/lib/rbac";

export const dynamic = "force-dynamic";

export default async function AssetsPage() {
  const actor = await requireActiveEmployee();
  await enforcePageModuleEnabled("assets");
  const isRegularEmployee = actor.role === "employee";
  const canManageAssets = actor.role === "hr_ga" || actor.role === "admin";

  const [
    categories,
    assets,
    loans,
    globalPolicy,
    employees,
    departments,
    subscriptionsBundle,
  ] = await Promise.all([
    listAssetCategories(),
    listAssetCatalog(),
    listAssetLoans(isRegularEmployee ? { employeeId: actor.id } : undefined),
    getGlobalAssetLoanPolicy(),
    canManageAssets ? listActiveApproverCandidates() : Promise.resolve([]),
    listActiveDepartments(),
    getSubscriptionsWorkspace(actor),
  ]);

  const todayIso = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta",
  });

  return (
    <AssetsWorkspace
      actor={actor}
      categories={categories}
      assets={assets}
      loans={loans}
      employees={employees}
      departments={departments}
      globalPolicy={globalPolicy}
      subscriptionsBundle={subscriptionsBundle}
      todayIso={todayIso}
    />
  );
}
