import { redirect } from "next/navigation";
import { ForbiddenError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  listActiveApproverCandidates,
  listActiveDepartments,
  listEmployees,
} from "@/features/employees/queries";
import { employeeStatusFilterSchema } from "@/features/employees/schemas";
import { EmployeeDirectory } from "@/features/employees/components/employee-directory";
import { MasterCsvPanel } from "@/features/employees/components/master-csv-panel";

export const dynamic = "force-dynamic";

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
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

  const resolvedParams = await searchParams;
  const search =
    typeof resolvedParams.search === "string" ? resolvedParams.search : "";
  const rawStatus =
    typeof resolvedParams.status === "string" ? resolvedParams.status : "all";
  const parsedStatus = employeeStatusFilterSchema.safeParse(rawStatus);
  const status = parsedStatus.success ? parsedStatus.data : "all";
  const departmentId =
    typeof resolvedParams.departmentId === "string"
      ? resolvedParams.departmentId
      : "all";

  const [employeesList, departments, approvers] = await Promise.all([
    listEmployees({ search, status, departmentId }),
    listActiveDepartments(),
    listActiveApproverCandidates(),
  ]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
          Karyawan & Siklus Kerja
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Kelola akun karyawan, pembekuan/offboarding, rehire, serta sinkronisasi
          master data CSV. Tidak ada penghapusan permanen (zero hard-delete).
        </p>
      </div>

      <EmployeeDirectory
        actorRole={actor.role}
        employees={employeesList}
        departments={departments}
        approvers={approvers}
        initialSearch={search}
        initialStatus={status}
        initialDepartmentId={departmentId}
      />

      <MasterCsvPanel />
    </div>
  );
}
