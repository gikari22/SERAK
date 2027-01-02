import { redirect } from "next/navigation";
import { ForbiddenError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { listActiveDepartments } from "@/features/employees/queries";
import { getAdminSettingsBundle } from "@/features/settings/queries";
import { ApprovalRulesForm } from "@/features/settings/components/approval-rules-form";
import { AssetPolicyForm } from "@/features/settings/components/asset-policy-form";
import { CategoryOverrideManager } from "@/features/settings/components/category-override-manager";
import { HrPolicyForm } from "@/features/settings/components/hr-policy-form";
import { TicketSlaForm } from "@/features/settings/components/ticket-sla-form";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  let forbidden = false;

  try {
    await requireActiveEmployee({ roles: ["admin"] });
  } catch (error) {
    if (error instanceof ForbiddenError) {
      forbidden = true;
    } else {
      throw error;
    }
  }

  if (forbidden) {
    redirect("/dashboard");
  }

  const [bundle, departments] = await Promise.all([
    getAdminSettingsBundle(),
    listActiveDepartments(),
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

      <HrPolicyForm initialPolicy={bundle.hrCompensationPolicy} />
      <AssetPolicyForm initialPolicy={bundle.assetLoanPolicy} />
      <CategoryOverrideManager
        categories={bundle.assetCategories}
        departments={departments}
      />
      <ApprovalRulesForm rules={bundle.approvalRules} />
      <TicketSlaForm initialSla={bundle.ticketSlaHours} />
    </div>
  );
}
