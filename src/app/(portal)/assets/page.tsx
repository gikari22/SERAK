import { requireActiveEmployee } from "@/shared/lib/rbac";
import { AssetsWorkspace } from "@/features/assets/components/assets-workspace";

export const dynamic = "force-dynamic";

export default async function AssetsPage() {
  const actor = await requireActiveEmployee();

  return <AssetsWorkspace actor={actor} />;
}
