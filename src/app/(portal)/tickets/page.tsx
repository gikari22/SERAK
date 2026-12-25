import { requireActiveEmployee } from "@/shared/lib/rbac";
import { TicketsWorkspace } from "@/features/tickets/components/tickets-workspace";

export const dynamic = "force-dynamic";

export default async function TicketsPage() {
  const actor = await requireActiveEmployee();

  return <TicketsWorkspace actor={actor} />;
}
