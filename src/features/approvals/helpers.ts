import type { UserRole } from "@/shared/constants/roles";

export interface DelegationRuleLike {
  id: string;
  leadId?: string;
  delegatorEmployeeId?: string;
  delegateId?: string;
  delegateEmployeeId?: string;
  startDate: string;
  endDate: string;
  reason?: string | null;
  isActive: boolean;
  revokedAt?: string | Date | null;
}

export interface ResolvedEffectiveApprover {
  effectiveApproverId: string;
  isDelegated: boolean;
  delegatorEmployeeId: string | null;
  delegationId: string | null;
  delegationReason: string | null;
}

const wibIsoDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Mengonversi tanggal ke string ISO lokal WIB (YYYY-MM-DD, Asia/Jakarta).
 */
export function toWibDateString(input: Date | string = new Date()): string {
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return wibIsoDateFormatter.format(parsed);
    }
    return wibIsoDateFormatter.format(new Date());
  }
  return wibIsoDateFormatter.format(input);
}

/**
 * Validasi apakah role karyawan berhak menerima delegasi approval.
 */
export function canRoleBeDelegate(role: UserRole): boolean {
  return role === "lead" || role === "hr_ga" || role === "admin";
}

/**
 * Memeriksa apakah delegasi OOO aktif pada tanggal WIB tertentu (inklusif startDate..endDate).
 */
export function isDelegationActiveOnDate(
  delegation: Pick<
    DelegationRuleLike,
    "isActive" | "startDate" | "endDate" | "revokedAt"
  >,
  nowWib: Date | string = new Date(),
): boolean {
  if (!delegation.isActive) {
    return false;
  }
  if (delegation.revokedAt !== null && delegation.revokedAt !== undefined) {
    return false;
  }
  if (!delegation.startDate || !delegation.endDate) {
    return false;
  }
  if (delegation.endDate < delegation.startDate) {
    return false;
  }
  const todayWib = toWibDateString(nowWib);
  return todayWib >= delegation.startDate && todayWib <= delegation.endDate;
}

function getDelegatorId(d: DelegationRuleLike): string {
  return d.delegatorEmployeeId ?? d.leadId ?? "";
}

function getDelegateId(d: DelegationRuleLike): string {
  return d.delegateEmployeeId ?? d.delegateId ?? "";
}

/**
 * Menentukan approver efektif untuk seorang approver asli dengan memeriksa
 * delegasi OOO aktif pada tanggal WIB saat ini. Anti self-delegation.
 */
export function resolveEffectiveApprover(
  originalApproverId: string,
  delegations: readonly DelegationRuleLike[],
  nowWib: Date | string = new Date(),
): ResolvedEffectiveApprover {
  const activeMatch = delegations.find((d) => {
    const delegator = getDelegatorId(d);
    const delegate = getDelegateId(d);
    if (!delegator || !delegate || delegator === delegate) {
      return false;
    }
    return (
      delegator === originalApproverId && isDelegationActiveOnDate(d, nowWib)
    );
  });

  if (!activeMatch) {
    return {
      effectiveApproverId: originalApproverId,
      isDelegated: false,
      delegatorEmployeeId: null,
      delegationId: null,
      delegationReason: null,
    };
  }

  return {
    effectiveApproverId: getDelegateId(activeMatch),
    isDelegated: true,
    delegatorEmployeeId: originalApproverId,
    delegationId: activeMatch.id,
    delegationReason: activeMatch.reason ?? null,
  };
}

/**
 * Menentukan apakah sebuah item antrean approval telah melewati batas SLA eskalasi.
 */
export function isApprovalSlaOverdue(
  item: {
    status: string;
    leadDeadlineAt: string | Date | null;
    escalatedAt: string | Date | null;
    escalatedFromLead?: boolean;
  },
  now: Date = new Date(),
): boolean {
  if (item.escalatedAt !== null || item.escalatedFromLead) {
    return true;
  }
  if (item.status !== "waiting_lead" || !item.leadDeadlineAt) {
    return false;
  }
  const deadline =
    item.leadDeadlineAt instanceof Date
      ? item.leadDeadlineAt
      : new Date(item.leadDeadlineAt);
  if (Number.isNaN(deadline.getTime())) {
    return false;
  }
  return now.getTime() >= deadline.getTime();
}

export function normalizeEscalationHours(
  escalationHours: number | null | undefined,
  escalateAfterMinutes: number,
): number {
  if (
    typeof escalationHours === "number" &&
    Number.isFinite(escalationHours) &&
    escalationHours >= 1 &&
    escalationHours <= 720
  ) {
    return Math.round(escalationHours);
  }
  return Math.max(1, Math.min(720, Math.round(escalateAfterMinutes / 60)));
}
