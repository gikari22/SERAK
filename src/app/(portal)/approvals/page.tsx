import { redirect } from "next/navigation";
import { ForbiddenError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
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

  return <ApprovalsWorkspace actor={actor} />;
}
