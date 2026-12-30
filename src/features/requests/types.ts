import type { EmploymentContractType } from "@/shared/constants/defaults";

/**
 * Tipe domain pengajuan HR selaras dengan `src/db/schema/hr-requests.ts`
 * dan enum di `src/db/schema/enums.ts`.
 */
export type RequestType = "leave" | "permit" | "overtime" | "attendance_fix";

export interface RequestActorProfile {
  id: string;
  nik: string;
  fullName: string;
  departmentName: string;
  contractType: EmploymentContractType;
  currentJoinDate: string;
}

export type RequestStatus =
  | "draft"
  | "waiting_lead"
  | "pending_hr"
  | "approved"
  | "rejected"
  | "cancelled";

export interface LeaveBalanceSummary {
  year: number;
  leaveType: string;
  quotaDays: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
}

export interface LeavePayload {
  kind: "leave";
  leaveSubtype: "tahunan" | "sakit" | "menikah" | "melahirkan" | "duka";
  startDate: string;
  endDate: string;
  durationDays: number;
  reason: string;
}

export interface PermitPayload {
  kind: "permit";
  permitCategory:
    | "datang_terlambat"
    | "pulang_cepat"
    | "urusan_pribadi"
    | "sakit_singkat"
    | "keperluan_mendadak";
  date: string;
  startTime: string;
  endTime: string;
  reason: string;
}

export interface OvertimePayload {
  kind: "overtime";
  mode: "rencana" | "aktual";
  date: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  workDescription: string;
  contractTypeSnapshot?: EmploymentContractType;
  estimatedHourlyRate?: number;
  estimatedOvertimePay?: number;
}

export interface AttendanceFixPayload {
  kind: "attendance_fix";
  issueCategory:
    | "lupa_tap_masuk"
    | "lupa_tap_pulang"
    | "kendala_mesin_absen"
    | "dinas_luar";
  date: string;
  expectedClockIn: string;
  expectedClockOut: string;
  reason: string;
}

export type RequestPayload =
  | LeavePayload
  | PermitPayload
  | OvertimePayload
  | AttendanceFixPayload;

export interface RequestApprovalRecord {
  id: string;
  stepLevel: 1 | 2;
  actorName: string;
  actorRoleLabel: string;
  action: "submit" | "warn" | "escalate" | "approve" | "reject" | "cancel";
  note: string | null;
  createdAt: string;
}

export interface HrRequestItem {
  id: string;
  requestNo: string;
  type: RequestType;
  requesterId: string;
  requesterNik: string;
  requesterName: string;
  departmentId: string;
  departmentName: string;
  currentLeadName: string | null;
  status: RequestStatus;
  submittedAt: string | null;
  leadWarningAt: string | null;
  leadDeadlineAt: string | null;
  isNearDeadline: boolean;
  escalatedFromLead: boolean;
  escalatedAt: string | null;
  payload: RequestPayload;
  attachmentFileName: string | null;
  attachmentSizeBytes: number | null;
  rejectReason: string | null;
  approvalHistory: RequestApprovalRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface TeamLeaveCalendarItem {
  id: string;
  employeeNik: string;
  employeeName: string;
  jobTitle: string;
  departmentName: string;
  leaveSubtype: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  status: "approved" | "pending_hr" | "waiting_lead";
}
