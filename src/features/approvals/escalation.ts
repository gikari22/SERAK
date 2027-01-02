import { timingSafeEqual } from "node:crypto";
import { and, eq, inArray, isNull, lte } from "drizzle-orm";
import { getDb } from "@/db";
import {
  approvalRules,
  approverDelegations,
  employees,
  notifications,
  requestApprovals,
  requests,
} from "@/db/schema";
import { logAudit } from "@/shared/lib/audit";
import { isDemoMode, simulateDemoEscalationSweep } from "@/shared/lib/demo";
import {
  isDelegationActiveOnDate,
  resolveEffectiveApprover,
  toWibDateString,
  type DelegationRuleLike,
} from "@/features/approvals/helpers";
import type { RequestType } from "@/features/requests/types";

export interface EscalatedRequestSummary {
  requestId: string;
  requestNo: string;
  type: RequestType;
  requesterId: string;
  requesterName: string;
  previousLeadId: string | null;
  effectiveApproverId: string | null;
  deadlineAt: string;
  escalatedAt: string;
}

export interface ApprovalEscalationSweepResult {
  sweptAt: string;
  scannedCount: number;
  escalatedCount: number;
  dryRun: boolean;
  escalatedItems: EscalatedRequestSummary[];
}

export interface PendingEscalationCandidate {
  id: string;
  requestNo: string;
  type: RequestType;
  requesterId: string;
  requesterName: string;
  currentLeadId: string | null;
  submittedAt: Date | null;
  leadDeadlineAt: Date | null;
  escalatedAt: Date | null;
}

export interface EscalationRuleLike {
  requestType: RequestType;
  escalationHours: number;
  escalateAfterMinutes: number;
  isActive: boolean;
}

export interface EscalationSweepDeps {
  loadPendingRequests: () => Promise<PendingEscalationCandidate[]>;
  loadApprovalRules: () => Promise<EscalationRuleLike[]>;
  loadActiveDelegations: () => Promise<DelegationRuleLike[]>;
  loadHrAdminIds: () => Promise<string[]>;
  markRequestEscalated: (
    requestId: string,
    escalatedAt: Date,
  ) => Promise<boolean>;
  recordApprovalHistory: (entry: {
    requestId: string;
    note: string;
  }) => Promise<void>;
  sendNotifications: (
    items: Array<{
      employeeId: string;
      type: string;
      title: string;
      message: string;
      targetUrl: string;
    }>,
  ) => Promise<void>;
  writeAudit: (entry: {
    action: string;
    entityType: string;
    entityId: string;
    beforeData: Record<string, unknown>;
    afterData: Record<string, unknown>;
  }) => Promise<void>;
}

/**
 * Verifikasi Bearer token CRON_SECRET secara aman (constant-time comparison).
 */
export function validateCronAuthorization(
  authHeader: string | null | undefined,
  cronSecret: string | undefined = process.env.CRON_SECRET,
): boolean {
  const secret = cronSecret?.trim();
  if (!secret || !authHeader) {
    return false;
  }
  const expected = `Bearer ${secret}`;
  const actualBuf = Buffer.from(authHeader.trim(), "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

function computeEffectiveDeadline(
  candidate: PendingEscalationCandidate,
  ruleMap: Map<RequestType, EscalationRuleLike>,
): Date | null {
  if (candidate.leadDeadlineAt) {
    return candidate.leadDeadlineAt;
  }
  if (!candidate.submittedAt) {
    return null;
  }
  const rule = ruleMap.get(candidate.type);
  if (rule && !rule.isActive) {
    return null;
  }
  const minutes = rule
    ? rule.escalateAfterMinutes || rule.escalationHours * 60
    : 48 * 60;
  return new Date(candidate.submittedAt.getTime() + minutes * 60_000);
}

/**
 * Menjalankan sweep eskalasi otomatis untuk antrean approval waiting_lead
 * yang telah melewati batas SLA dan belum memiliki escalatedAt.
 * Idempoten: item yang sudah memiliki escalatedAt tidak akan dieskalasi ulang.
 */
export async function runApprovalEscalationSweep(
  now: Date = new Date(),
  options?: {
    dryRun?: boolean;
    deps?: EscalationSweepDeps;
    actorEmployeeId?: string | null;
    actorRole?: string | null;
  },
): Promise<ApprovalEscalationSweepResult> {
  const dryRun = options?.dryRun ?? false;

  if (!options?.deps && isDemoMode()) {
    return simulateDemoEscalationSweep(now, { dryRun });
  }

  const deps: EscalationSweepDeps = options?.deps ?? createDbEscalationDeps(options);

  const [candidates, rules, delegations, hrAdminIds] = await Promise.all([
    deps.loadPendingRequests(),
    deps.loadApprovalRules(),
    deps.loadActiveDelegations(),
    deps.loadHrAdminIds(),
  ]);

  const ruleMap = new Map(rules.map((r) => [r.requestType, r]));
  const activeDelegations = delegations.filter((d) =>
    isDelegationActiveOnDate(d, now),
  );

  const escalatedItems: EscalatedRequestSummary[] = [];

  for (const candidate of candidates) {
    // Idempotency guard
    if (candidate.escalatedAt !== null) {
      continue;
    }

    const rule = ruleMap.get(candidate.type);
    if (rule && !rule.isActive) {
      continue;
    }

    const deadline = computeEffectiveDeadline(candidate, ruleMap);
    if (!deadline || now.getTime() < deadline.getTime()) {
      continue;
    }

    const resolved = candidate.currentLeadId
      ? resolveEffectiveApprover(
          candidate.currentLeadId,
          activeDelegations,
          now,
        )
      : null;

    if (!dryRun) {
      const updated = await deps.markRequestEscalated(candidate.id, now);
      if (!updated) {
        // Sudah dieskalasi oleh proses lain secara konkuren
        continue;
      }

      await deps.recordApprovalHistory({
        requestId: candidate.id,
        note: `Eskalasi otomatis ke HR karena melewati SLA persetujuan atasan (${deadline.toISOString()}).`,
      });

      const notifBatch: Array<{
        employeeId: string;
        type: string;
        title: string;
        message: string;
        targetUrl: string;
      }> = [];
      const notifiedIds = new Set<string>();

      if (resolved?.effectiveApproverId) {
        notifiedIds.add(resolved.effectiveApproverId);
        notifBatch.push({
          employeeId: resolved.effectiveApproverId,
          type: "approval_escalated",
          title: `SLA Lewat — Eskalasi ${candidate.requestNo}`,
          message: `Pengajuan dari ${candidate.requesterName} telah melewati batas SLA atasan dan dieskalasikan otomatis ke antrean HR.`,
          targetUrl: "/approvals",
        });
      }

      if (
        candidate.currentLeadId &&
        !notifiedIds.has(candidate.currentLeadId)
      ) {
        notifiedIds.add(candidate.currentLeadId);
        notifBatch.push({
          employeeId: candidate.currentLeadId,
          type: "approval_escalated",
          title: `SLA Lewat — Eskalasi ${candidate.requestNo}`,
          message: `Pengajuan dari ${candidate.requesterName} telah melewati batas SLA dan diteruskan otomatis ke antrean HR.`,
          targetUrl: "/approvals",
        });
      }

      for (const hrId of hrAdminIds) {
        if (notifiedIds.has(hrId)) continue;
        notifiedIds.add(hrId);
        notifBatch.push({
          employeeId: hrId,
          type: "approval_escalated",
          title: `Eskalasi Otomatis: ${candidate.requestNo}`,
          message: `Pengajuan dari ${candidate.requesterName} melewati SLA persetujuan atasan dan kini masuk antrean eskalasi HR.`,
          targetUrl: "/approvals",
        });
      }

      if (notifBatch.length > 0) {
        await deps.sendNotifications(notifBatch);
      }

      await deps.writeAudit({
        action: "APPROVAL_AUTO_ESCALATED",
        entityType: "hr_request",
        entityId: candidate.id,
        beforeData: {
          status: "waiting_lead",
          escalatedAt: null,
          escalatedFromLead: false,
        },
        afterData: {
          requestNo: candidate.requestNo,
          status: "pending_hr",
          escalatedAt: now.toISOString(),
          escalatedFromLead: true,
          previousLeadId: candidate.currentLeadId,
          effectiveApproverId: resolved?.effectiveApproverId ?? null,
        },
      });
    }

    escalatedItems.push({
      requestId: candidate.id,
      requestNo: candidate.requestNo,
      type: candidate.type,
      requesterId: candidate.requesterId,
      requesterName: candidate.requesterName,
      previousLeadId: candidate.currentLeadId,
      effectiveApproverId: resolved?.effectiveApproverId ?? null,
      deadlineAt: deadline.toISOString(),
      escalatedAt: now.toISOString(),
    });
  }

  return {
    sweptAt: now.toISOString(),
    scannedCount: candidates.length,
    escalatedCount: escalatedItems.length,
    dryRun,
    escalatedItems,
  };
}

function createDbEscalationDeps(options?: {
  actorEmployeeId?: string | null;
  actorRole?: string | null;
}): EscalationSweepDeps {
  const db = getDb();

  return {
    loadPendingRequests: async () => {
      const rows = await db
        .select({
          id: requests.id,
          requestNo: requests.requestNo,
          type: requests.type,
          requesterId: requests.requesterId,
          requesterName: employees.fullName,
          currentLeadId: requests.currentLeadId,
          submittedAt: requests.submittedAt,
          leadDeadlineAt: requests.leadDeadlineAt,
          escalatedAt: requests.escalatedAt,
        })
        .from(requests)
        .innerJoin(employees, eq(requests.requesterId, employees.id))
        .where(
          and(eq(requests.status, "waiting_lead"), isNull(requests.escalatedAt)),
        );
      return rows;
    },
    loadApprovalRules: async () => {
      return db
        .select({
          requestType: approvalRules.requestType,
          escalationHours: approvalRules.escalationHours,
          escalateAfterMinutes: approvalRules.escalateAfterMinutes,
          isActive: approvalRules.isActive,
        })
        .from(approvalRules);
    },
    loadActiveDelegations: async () => {
      const todayWib = toWibDateString(new Date());
      return db
        .select({
          id: approverDelegations.id,
          leadId: approverDelegations.leadId,
          delegateId: approverDelegations.delegateId,
          startDate: approverDelegations.startDate,
          endDate: approverDelegations.endDate,
          reason: approverDelegations.reason,
          isActive: approverDelegations.isActive,
          revokedAt: approverDelegations.revokedAt,
        })
        .from(approverDelegations)
        .where(
          and(
            eq(approverDelegations.isActive, true),
            isNull(approverDelegations.revokedAt),
            lte(approverDelegations.startDate, todayWib),
          ),
        );
    },
    loadHrAdminIds: async () => {
      const rows = await db
        .select({ id: employees.id })
        .from(employees)
        .where(
          and(
            eq(employees.status, "active"),
            inArray(employees.role, ["hr_ga", "admin"]),
          ),
        );
      return rows.map((r) => r.id);
    },
    markRequestEscalated: async (requestId, escalatedAt) => {
      const updated = await db
        .update(requests)
        .set({
          status: "pending_hr",
          escalatedFromLead: true,
          escalatedAt,
          updatedAt: escalatedAt,
        })
        .where(
          and(
            eq(requests.id, requestId),
            eq(requests.status, "waiting_lead"),
            isNull(requests.escalatedAt),
          ),
        )
        .returning({ id: requests.id });
      return updated.length > 0;
    },
    recordApprovalHistory: async ({ requestId, note }) => {
      await db.insert(requestApprovals).values({
        requestId,
        stepLevel: 1,
        actorId: null,
        action: "escalate",
        note,
      });
    },
    sendNotifications: async (items) => {
      if (items.length === 0) return;
      await db.insert(notifications).values(
        items.map((item) => ({
          employeeId: item.employeeId,
          type: item.type,
          title: item.title.slice(0, 150),
          message: item.message,
          targetUrl: item.targetUrl,
          isRead: false,
        })),
      );
    },
    writeAudit: async (entry) => {
      await logAudit({
        actorEmployeeId: options?.actorEmployeeId ?? null,
        actorRole: options?.actorRole ?? "system_cron",
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        beforeData: entry.beforeData,
        afterData: entry.afterData,
      });
    },
  };
}
