/**
 * Tipe domain ticketing antar divisi selaras dengan `src/db/schema/tickets.ts`
 * dan enum di `src/db/schema/enums.ts`.
 */
export type TicketPriority = "low" | "medium" | "high" | "urgent";

export type TicketStatus =
  | "open"
  | "in_progress"
  | "waiting"
  | "resolved"
  | "closed";

export type TicketSlaStatus = "on_track" | "warning" | "overdue";

export interface TicketDepartmentOption {
  id: string;
  code: string;
  name: string;
}

export interface TicketAssigneeOption {
  id: string;
  nik: string;
  fullName: string;
  departmentCode: string;
}

export interface TicketCommentItem {
  id: string;
  ticketId: string;
  authorId: string;
  authorNik: string;
  authorName: string;
  authorDepartmentCode: string;
  body: string;
  attachmentFileName: string | null;
  attachmentSizeBytes: number | null;
  createdAt: string;
}

export interface TicketLinkedAssetSummary {
  id: string;
  assetCode: string;
  name: string;
  status: "tersedia" | "dipinjam" | "rusak";
  location: string | null;
}

export interface TicketItem {
  id: string;
  ticketNo: string;
  reporterId: string;
  reporterNik: string;
  reporterName: string;
  sourceDepartmentCode: string;
  sourceDepartmentName: string;
  targetDepartmentId: string;
  targetDepartmentCode: string;
  targetDepartmentName: string;
  assigneeId: string | null;
  assigneeNik: string | null;
  assigneeName: string | null;
  linkedAssetId?: string | null;
  linkedAsset?: TicketLinkedAssetSummary | null;
  category: string;
  priority: TicketPriority;
  status: TicketStatus;
  title: string;
  description: string;
  attachmentFileName: string | null;
  attachmentSizeBytes: number | null;
  erpRefNumber: string | null;
  slaDueAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
  comments: TicketCommentItem[];
  createdAt: string;
  updatedAt: string;
}
