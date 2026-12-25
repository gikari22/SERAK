export type NotificationType =
  | "approval_waiting"
  | "lead_warning"
  | "escalated_to_hr"
  | "request_approved"
  | "request_rejected"
  | "loan_overdue"
  | "ticket_assigned"
  | "ticket_reply";

/**
 * Selaras dengan tabel `notifications` di `src/db/schema/system.ts`.
 */
export interface NotificationRecord {
  id: string;
  employeeId: string;
  type: NotificationType;
  title: string;
  message: string;
  targetUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}
