import { redirect } from "next/navigation";
import { ForbiddenError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { isStrictSystemOwner } from "@/features/feature-flags/helpers";
import { listActiveDepartments } from "@/features/employees/queries";
import { getAdminSettingsBundle } from "@/features/settings/queries";
import { ApprovalRulesForm } from "@/features/settings/components/approval-rules-form";
import { AssetPolicyForm } from "@/features/settings/components/asset-policy-form";
import { CategoryOverrideManager } from "@/features/settings/components/category-override-manager";
import { GlobalModuleControlPanel } from "@/features/settings/components/global-module-control-panel";
import { HrPolicyForm } from "@/features/settings/components/hr-policy-form";
import { TicketSlaForm } from "@/features/settings/components/ticket-sla-form";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  let actor: Awaited<ReturnType<typeof requireActiveEmployee>> | null = null;
  let forbidden = false;

  try {
    actor = await requireActiveEmployee({ roles: ["admin", "hr_ga"] });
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

  const isAdmin = actor.role === "admin";
  const canEditGlobalModules = isStrictSystemOwner(actor);

  const [bundle, departments] = await Promise.all([
    getAdminSettingsBundle(),
    isAdmin ? listActiveDepartments() : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
          Pengaturan Sistem
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Atur seluruh parameter operasional secara dinamis tanpa mengubah kode.
          Setiap perubahan tercatat otomatis di audit log.
        </p>
      </div>

      <GlobalModuleControlPanel
        initialModules={bundle.enabledModules}
        canEdit={canEditGlobalModules}
      />

      {isAdmin ? (
        <>
          <HrPolicyForm initialPolicy={bundle.hrCompensationPolicy} />
          <AssetPolicyForm initialPolicy={bundle.assetLoanPolicy} />
          <CategoryOverrideManager
            categories={bundle.assetCategories}
            departments={departments}
          />
        </>
      ) : null}

      <ApprovalRulesForm
        rules={bundle.approvalRules}
        canRunSweep={isAdmin}
      />

      {isAdmin ? <TicketSlaForm initialSla={bundle.ticketSlaHours} /> : null}
    </div>
  );
}
