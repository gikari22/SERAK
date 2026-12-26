import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  getTicketSlaHours,
  listTicketAssigneeOptions,
  listTicketDepartmentOptions,
  listTickets,
} from "@/features/tickets/queries";
import { TicketsWorkspace } from "@/features/tickets/components/tickets-workspace";

export const dynamic = "force-dynamic";

export default async function TicketsPage() {
  const actor = await requireActiveEmployee();

  const [initialTickets, departments, assignees, slaHours] = await Promise.all([
    listTickets(actor),
    listTicketDepartmentOptions(),
    listTicketAssigneeOptions(),
    getTicketSlaHours(),
  ]);

  return (
    <TicketsWorkspace
      actor={actor}
      initialTickets={initialTickets}
      departments={departments}
      assignees={assignees}
      slaHours={slaHours}
    />
  );
}