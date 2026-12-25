import { notFound, redirect } from "next/navigation";
import { ForbiddenError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  getEmployeeDetailWithHistory,
  listActiveApproverCandidates,
  listActiveDepartments,
} from "@/features/employees/queries";
import { EmployeeDetailView } from "@/features/employees/components/employee-detail-view";

export const dynamic = "force-dynamic";

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  let actor: Awaited<ReturnType<typeof requireActiveEmployee>> | null = null;
  let forbidden = false;

  try {
    actor = await requireActiveEmployee({ roles: ["hr_ga", "admin"] });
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

  const { id } = await params;
  const [detail, departments, approvers] = await Promise.all([
    getEmployeeDetailWithHistory(id),
    listActiveDepartments(),
    listActiveApproverCandidates(),
  ]);

  if (!detail) {
    notFound();
  }

  return (
    <EmployeeDetailView
      actorId={actor.id}
      actorRole={actor.role}
      detail={detail}
      departments={departments}
      approvers={approvers}
    />
  );
}
