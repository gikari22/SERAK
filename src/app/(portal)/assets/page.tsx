import { AssetsWorkspace } from "@/features/assets/components/assets-workspace";
import {
  listAssetCatalog,
  listAssetCategories,
  listAssetLoans,
} from "@/features/assets/queries";
import { getGlobalAssetLoanPolicy } from "@/features/settings/queries";
import { requireActiveEmployee } from "@/shared/lib/rbac";

export const dynamic = "force-dynamic";

export default async function AssetsPage() {
  const actor = await requireActiveEmployee();
  const isRegularEmployee = actor.role === "employee";

  const [categories, assets, loans, globalPolicy] = await Promise.all([
    listAssetCategories(),
    listAssetCatalog(),
    listAssetLoans(isRegularEmployee ? { employeeId: actor.id } : undefined),
    getGlobalAssetLoanPolicy(),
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
      globalPolicy={globalPolicy}
      todayIso={todayIso}
    />
  );
}