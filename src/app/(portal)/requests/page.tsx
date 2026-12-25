import { requireActiveEmployee } from "@/shared/lib/rbac";
import { RequestsWorkspace } from "@/features/requests/components/requests-workspace";

export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  const actor = await requireActiveEmployee();

  return <RequestsWorkspace actor={actor} />;
}
