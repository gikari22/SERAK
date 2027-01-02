import type {
  RequestStatus,
  RequestType,
} from "@/features/requests/types";

/**
 * Tipe domain antrean approval & delegasi selaras dengan tabel
 * `requests`, `request_approvals`, dan `approver_delegations` di
 * `src/db/schema/hr-requests.ts`.
 */
export type ApprovalQueueTab =
  | "need_action"
  | "escalated_hr"
  | "history"
  | "delegations";

export interface ApprovalQueueItem {
  id: string;
  requestNo: string;
  type: RequestType;
  requesterId: string;
  requesterNik: string;
  requesterName: string;
  departmentCode: string;
  departmentName: string;
  currentLeadId?: string | null;
  currentLeadName: string | null;
  isDelegated?: boolean;
  delegatedFromName?: string | null;
  delegatedFromNik?: string | null;
  isOverdueSla?: boolean;
  status: RequestStatus;
  stepLevel: 1 | 2;
  submittedAt: string;
  leadWarningAt: string;
  leadDeadlineAt: string;
  isNearDeadline: boolean;
  escalatedFromLead: boolean;
  escalatedAt: string | null;
  summaryTitle: string;
  scheduleMono: string;
  detailText: string;
  attachmentFileName: string | null;
  rejectReason: string | null;
  lastDecisionBy: string | null;
  lastDecisionAt: string | null;
  lastDecisionNote: string | null;
}

export interface ApproverDelegationRecord {
  id: string;
  leadId: string;
  leadNik: string;
  leadName: string;
  delegateId: string;
  delegateNik: string;
  delegateName: string;
  departmentName: string;
  startDate: string;
  endDate: string;
  reason?: string | null;
  isActive: boolean;
  createdBy?: string | null;
  revokedAt?: string | null;
  createdAt: string;
}

export interface DelegateCandidate {
  id: string;
  nik: string;
  fullName: string;
  departmentCode: string;
  departmentName: string;
  roleLabel: string;
}
