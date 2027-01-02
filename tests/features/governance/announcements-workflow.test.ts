import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cookieJar = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = cookieJar.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
    set: (name: string, value: string) => {
      cookieJar.set(name, value);
    },
    delete: (name: string) => {
      cookieJar.delete(name);
    },
  })),
  headers: vi.fn(async () => {
    const cookieHeader = Array.from(cookieJar.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
    return new Headers(cookieHeader ? { cookie: cookieHeader } : {});
  }),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import * as dbModule from "@/db";
import {
  DEMO_ACCOUNTS,
  DEMO_ANNOUNCEMENTS,
  DEMO_APPROVAL_RULES,
  DEMO_APPROVER_DELEGATIONS,
  DEMO_DEPARTMENTS,
  DEMO_EMPLOYEES,
  DEMO_ROLE_COOKIE,
  getDemoSession,
  resetDemoGovernanceState,
} from "@/shared/lib/demo";
import {
  canEmployeeAcknowledgeAnnouncement,
  canEmployeeViewAnnouncement,
  computeReadReceiptPercentage,
  isValidExternalDocumentUrl,
  sortAnnouncementsPinnedFirst,
} from "@/features/announcements/helpers";
import {
  createAnnouncementSchema,
  updateAnnouncementSchema,
} from "@/features/announcements/schemas";
import {
  getAnnouncementReadReceipts,
  getDashboardAnnouncementHighlights,
  getUnreadRequiredAnnouncementCount,
  listAnnouncementsForActor,
} from "@/features/announcements/queries";
import {
  acknowledgeAnnouncementAction,
  archiveAnnouncementAction,
  createAnnouncementAction,
  getAnnouncementReadReceiptsAction,
  togglePinAnnouncementAction,
  updateAnnouncementAction,
} from "@/features/announcements/actions";
import {
  canRoleBeDelegate,
  isDelegationActiveOnDate,
  resolveEffectiveApprover,
  toWibDateString,
} from "@/features/approvals/helpers";
import { createDelegationSchema } from "@/features/approvals/schemas";
import {
  createApproverDelegationAction,
  revokeApproverDelegationAction,
} from "@/features/approvals/actions";
import {
  runApprovalEscalationSweep,
  validateCronAuthorization,
  type EscalationSweepDeps,
  type PendingEscalationCandidate,
} from "@/features/approvals/escalation";
import {
  saveApprovalRulesAction,
  triggerApprovalEscalationSweepAction,
} from "@/features/settings/actions";
import {
  GET as cronGetHandler,
  POST as cronPostHandler,
} from "@/app/api/cron/escalate-approvals/route";

describe("features/governance — announcements, OOO delegation & escalation engine", () => {
  const originalDemoMode = process.env.DEMO_MODE;
  const originalPublicDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE;
  const originalCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    cookieJar.clear();
    resetDemoGovernanceState();
    delete process.env.DEMO_MODE;
    delete process.env.NEXT_PUBLIC_DEMO_MODE;
    delete process.env.CRON_SECRET;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cookieJar.clear();
    resetDemoGovernanceState();
    if (originalDemoMode === undefined) {
      delete process.env.DEMO_MODE;
    } else {
      process.env.DEMO_MODE = originalDemoMode;
    }
    if (originalPublicDemoMode === undefined) {
      delete process.env.NEXT_PUBLIC_DEMO_MODE;
    } else {
      process.env.NEXT_PUBLIC_DEMO_MODE = originalPublicDemoMode;
    }
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
    }
  });

  // ==========================================================================
  // 1. Scoping & Anti-IDOR /announcements + URL Protocol Validation
  // ==========================================================================
  it("enforces company vs department scoping, expiry, archive anti-IDOR, and strict documentUrl protocols", () => {
    const deptWh = DEMO_DEPARTMENTS.find((d) => d.code === "WH")!.id;
    const deptFin = DEMO_DEPARTMENTS.find((d) => d.code === "FIN")!.id;
    const now = new Date("2027-01-02T05:00:00.000Z");

    // Company-wide active announcement -> visible to all
    expect(
      canEmployeeViewAnnouncement(
        { isActive: true, targetDepartmentId: null, expiresAt: null },
        { role: "employee", departmentId: deptFin },
        now,
      ),
    ).toBe(true);

    // Department-specific announcement -> visible to same dept, hidden from other dept
    expect(
      canEmployeeViewAnnouncement(
        { isActive: true, targetDepartmentId: deptWh, expiresAt: null },
        { role: "employee", departmentId: deptWh },
        now,
      ),
    ).toBe(true);
    expect(
      canEmployeeViewAnnouncement(
        { isActive: true, targetDepartmentId: deptWh, expiresAt: null },
        { role: "employee", departmentId: deptFin },
        now,
      ),
    ).toBe(false);
    expect(
      canEmployeeViewAnnouncement(
        { isActive: true, targetDepartmentId: deptWh, expiresAt: null },
        { role: "lead", departmentId: deptFin },
        now,
      ),
    ).toBe(false);

    // HR/GA & Admin can view all departments & archived items for management
    expect(
      canEmployeeViewAnnouncement(
        { isActive: false, targetDepartmentId: deptWh, expiresAt: null },
        { role: "hr_ga", departmentId: deptFin },
        now,
      ),
    ).toBe(true);
    expect(
      canEmployeeViewAnnouncement(
        { isActive: false, targetDepartmentId: deptWh, expiresAt: null },
        { role: "employee", departmentId: deptWh },
        now,
      ),
    ).toBe(false);

    // Expired announcement -> hidden for employee/lead & cannot be acknowledged
    expect(
      canEmployeeViewAnnouncement(
        {
          isActive: true,
          targetDepartmentId: null,
          expiresAt: "2027-01-01T23:59:59.000Z",
        },
        { role: "employee", departmentId: deptWh },
        now,
      ),
    ).toBe(false);
    expect(
      canEmployeeAcknowledgeAnnouncement(
        {
          isActive: true,
          targetDepartmentId: deptWh,
          expiresAt: null,
        },
        { role: "employee", departmentId: deptFin },
        now,
      ),
    ).toBe(false);

    // Protocol validation for documentUrl
    expect(isValidExternalDocumentUrl(null)).toBe(true);
    expect(isValidExternalDocumentUrl("")).toBe(true);
    expect(isValidExternalDocumentUrl("https://docs.serak.id/sop.pdf")).toBe(
      true,
    );
    expect(isValidExternalDocumentUrl("http://intranet.local/memo")).toBe(true);
    expect(isValidExternalDocumentUrl("javascript:alert(1)")).toBe(false);
    expect(isValidExternalDocumentUrl("JAVASCRIPT:void(0)")).toBe(false);
    expect(isValidExternalDocumentUrl("data:text/html,<script>1</script>")).toBe(
      false,
    );
    expect(isValidExternalDocumentUrl("file:///etc/passwd")).toBe(false);

    // Zod schema validation rejects javascript: protocol
    expect(
      createAnnouncementSchema.safeParse({
        category: "sop",
        title: "SOP Uji Validasi",
        content: "Isi SOP minimal sepuluh karakter untuk uji validasi.",
        documentUrl: "javascript:alert('xss')",
      }).success,
    ).toBe(false);

    expect(
      createAnnouncementSchema.safeParse({
        category: "sop",
        title: "SOP Uji Validasi",
        content: "Isi SOP minimal sepuluh karakter untuk uji validasi.",
        documentUrl: "https://docs.serak.id/sop/v1.pdf",
        isPinned: true,
        requiresAcknowledgment: true,
      }).success,
    ).toBe(true);

    expect(
      updateAnnouncementSchema.safeParse({
        id: "70000000-0000-4000-8000-000000000001",
        category: "memo",
        title: "Memo Revisi",
        content: "Isi memo revisi yang valid dan informatif.",
        documentUrl: "data:text/plain,bad",
      }).success,
    ).toBe(false);

    // Pinned ordering
    const sorted = sortAnnouncementsPinnedFirst([
      { id: "a", isPinned: false, publishedAt: "2027-01-02T10:00:00.000Z" },
      { id: "b", isPinned: true, publishedAt: "2027-01-01T10:00:00.000Z" },
      { id: "c", isPinned: true, publishedAt: "2027-01-02T08:00:00.000Z" },
    ]);
    expect(sorted.map((s) => s.id)).toEqual(["c", "b", "a"]);
  });

  // ==========================================================================
  // 2. Idempotent Read Receipts & Statistics
  // ==========================================================================
  it("records idempotent read receipts and computes read statistics accurately with RBAC enforcement", async () => {
    process.env.DEMO_MODE = "true";
    const getDbSpy = vi.spyOn(dbModule, "getDb");

    expect(computeReadReceiptPercentage(0, 0)).toBe(0);
    expect(computeReadReceiptPercentage(3, 12)).toBe(25);
    expect(computeReadReceiptPercentage(15, 10)).toBe(100);

    const empActor = getDemoSession("employee");
    const hrActor = getDemoSession("hr_ga");
    const targetAnnouncementId = DEMO_ANNOUNCEMENTS[0]!.id; // Payroll cutoff (requiresAck: true)

    const unreadBefore = await getUnreadRequiredAnnouncementCount(empActor);
    expect(unreadBefore).toBeGreaterThanOrEqual(2);

    const statsBefore = await getAnnouncementReadReceipts(
      hrActor,
      targetAnnouncementId,
    );
    const readCountBefore = statsBefore.readCount;

    // First acknowledgment by employee
    cookieJar.set(DEMO_ROLE_COOKIE, "employee");
    const firstAck = await acknowledgeAnnouncementAction(targetAnnouncementId);
    expect(firstAck.ok).toBe(true);
    if (firstAck.ok) {
      expect(firstAck.data.alreadyAcknowledged).toBe(false);
    }

    // Second acknowledgment is idempotent (no duplicate count)
    const secondAck = await acknowledgeAnnouncementAction(targetAnnouncementId);
    expect(secondAck.ok).toBe(true);
    if (secondAck.ok) {
      expect(secondAck.data.alreadyAcknowledged).toBe(true);
    }

    const unreadAfter = await getUnreadRequiredAnnouncementCount(empActor);
    expect(unreadAfter).toBe(unreadBefore - 1);

    const statsAfter = await getAnnouncementReadReceipts(
      hrActor,
      targetAnnouncementId,
    );
    expect(statsAfter.readCount).toBe(readCountBefore + 1);
    expect(statsAfter.percentage).toBe(
      computeReadReceiptPercentage(
        statsAfter.readCount,
        statsAfter.totalAudience,
      ),
    );

    // Employee cannot read receipts list (RBAC)
    const denied =
      await getAnnouncementReadReceiptsAction(targetAnnouncementId);
    expect(denied.ok).toBe(false);

    // Employee from FIN cannot view WH-only announcement
    const finEmployee = DEMO_EMPLOYEES.find((e) => e.nik === "KRY004")!;
    const finItems = await listAnnouncementsForActor({
      id: finEmployee.id,
      role: finEmployee.role,
      departmentId: finEmployee.departmentId,
    });
    const whOnlyAnnouncement = DEMO_ANNOUNCEMENTS.find(
      (a) => a.targetDepartmentId !== null,
    )!;
    expect(finItems.some((item) => item.id === whOnlyAnnouncement.id)).toBe(
      false,
    );

    expect(getDbSpy).not.toHaveBeenCalled();
  });

  // ==========================================================================
  // 3. OOO Delegation Validation, WIB Date Range & resolveEffectiveApprover
  // ==========================================================================
  it("validates OOO delegation rules, WIB date boundaries, and resolveEffectiveApprover", async () => {
    // Schema validation: endDate < startDate rejected
    expect(
      createDelegationSchema.safeParse({
        delegateId: DEMO_ACCOUNTS.hr_ga.id,
        startDate: "2027-01-10",
        endDate: "2027-01-05",
      }).success,
    ).toBe(false);

    expect(
      createDelegationSchema.safeParse({
        delegateId: DEMO_ACCOUNTS.hr_ga.id,
        startDate: "2027-01-05",
        endDate: "2027-01-10",
        reason: "Cuti tahunan",
      }).success,
    ).toBe(true);

    // Role eligibility for delegate
    expect(canRoleBeDelegate("employee")).toBe(false);
    expect(canRoleBeDelegate("lead")).toBe(true);
    expect(canRoleBeDelegate("hr_ga")).toBe(true);
    expect(canRoleBeDelegate("admin")).toBe(true);

    // WIB timezone conversion: 2027-01-01T18:30:00Z = 2027-01-02 01:30 WIB
    expect(toWibDateString(new Date("2027-01-01T18:30:00.000Z"))).toBe(
      "2027-01-02",
    );
    expect(toWibDateString(new Date("2027-01-01T16:59:59.000Z"))).toBe(
      "2027-01-01",
    );

    const sampleDelegation = {
      id: "del-1",
      leadId: "lead-A",
      delegateId: "lead-B",
      startDate: "2027-01-02",
      endDate: "2027-01-05",
      reason: "Dinas luar",
      isActive: true,
      revokedAt: null,
    };

    // Active on 2027-01-01T18:00:00Z because it is already 2027-01-02 WIB
    expect(
      isDelegationActiveOnDate(
        sampleDelegation,
        new Date("2027-01-01T18:00:00.000Z"),
      ),
    ).toBe(true);
    // Not active on 2027-01-01 WIB
    expect(
      isDelegationActiveOnDate(
        sampleDelegation,
        new Date("2027-01-01T10:00:00.000Z"),
      ),
    ).toBe(false);
    // Not active when revoked
    expect(
      isDelegationActiveOnDate(
        { ...sampleDelegation, revokedAt: "2027-01-02T03:00:00.000Z" },
        "2027-01-03",
      ),
    ).toBe(false);
    // Not active when isActive=false
    expect(
      isDelegationActiveOnDate(
        { ...sampleDelegation, isActive: false },
        "2027-01-03",
      ),
    ).toBe(false);

    // resolveEffectiveApprover
    const resolvedActive = resolveEffectiveApprover(
      "lead-A",
      [sampleDelegation],
      "2027-01-03",
    );
    expect(resolvedActive).toEqual({
      effectiveApproverId: "lead-B",
      isDelegated: true,
      delegatorEmployeeId: "lead-A",
      delegationId: "del-1",
      delegationReason: "Dinas luar",
    });

    const resolvedExpired = resolveEffectiveApprover(
      "lead-A",
      [sampleDelegation],
      "2027-01-06",
    );
    expect(resolvedExpired).toEqual({
      effectiveApproverId: "lead-A",
      isDelegated: false,
      delegatorEmployeeId: null,
      delegationId: null,
      delegationReason: null,
    });

    // Self-delegation ignored by resolver & rejected by action
    const resolvedSelf = resolveEffectiveApprover(
      "lead-A",
      [{ ...sampleDelegation, delegateId: "lead-A" }],
      "2027-01-03",
    );
    expect(resolvedSelf.isDelegated).toBe(false);

    process.env.DEMO_MODE = "true";
    cookieJar.set(DEMO_ROLE_COOKIE, "lead");
    const selfRes = await createApproverDelegationAction({
      delegateId: DEMO_ACCOUNTS.lead.id,
      startDate: "2027-01-02",
      endDate: "2027-01-05",
    });
    expect(selfRes.ok).toBe(false);

    // Regular employee rejected as delegate
    const empDelegateRes = await createApproverDelegationAction({
      delegateId: DEMO_ACCOUNTS.employee.id,
      startDate: "2027-01-02",
      endDate: "2027-01-05",
    });
    expect(empDelegateRes.ok).toBe(false);
  });

  // ==========================================================================
  // 4. runApprovalEscalationSweep (SLA, Idempotency) & CRON_SECRET Guard
  // ==========================================================================
  it("escalates overdue pending approvals idempotently and enforces 401 CRON_SECRET guard", async () => {
    const now = new Date("2027-01-02T10:00:00.000Z");

    const store: PendingEscalationCandidate[] = [
      {
        id: "req-overdue",
        requestNo: "IZIN/2027/0001",
        type: "permit",
        requesterId: "emp-1",
        requesterName: "Budi Gudang",
        currentLeadId: "lead-1",
        submittedAt: new Date("2027-01-01T01:00:00.000Z"),
        leadDeadlineAt: new Date("2027-01-01T05:00:00.000Z"),
        escalatedAt: null,
      },
      {
        id: "req-within-sla",
        requestNo: "CUTI/2027/0002",
        type: "leave",
        requesterId: "emp-2",
        requesterName: "Sari Operasional",
        currentLeadId: "lead-2",
        submittedAt: new Date("2027-01-02T08:00:00.000Z"),
        leadDeadlineAt: new Date("2027-01-04T08:00:00.000Z"),
        escalatedAt: null,
      },
      {
        id: "req-already-escalated",
        requestNo: "SPL/2027/0003",
        type: "overtime",
        requesterId: "emp-3",
        requesterName: "Joko Shift",
        currentLeadId: "lead-1",
        submittedAt: new Date("2027-01-01T01:00:00.000Z"),
        leadDeadlineAt: new Date("2027-01-01T07:00:00.000Z"),
        escalatedAt: new Date("2027-01-01T08:00:00.000Z"),
      },
    ];

    const recordHistorySpy = vi.fn().mockResolvedValue(undefined);
    const sendNotifsSpy = vi.fn().mockResolvedValue(undefined);
    const writeAuditSpy = vi.fn().mockResolvedValue(undefined);

    const deps: EscalationSweepDeps = {
      loadPendingRequests: async () =>
        store.filter((item) => item.escalatedAt === null),
      loadApprovalRules: async () => [
        {
          requestType: "permit",
          escalationHours: 4,
          escalateAfterMinutes: 240,
          isActive: true,
        },
        {
          requestType: "leave",
          escalationHours: 48,
          escalateAfterMinutes: 2880,
          isActive: true,
        },
      ],
      loadActiveDelegations: async () => [
        {
          id: "del-active",
          leadId: "lead-1",
          delegateId: "lead-delegate",
          startDate: "2027-01-01",
          endDate: "2027-01-05",
          isActive: true,
          revokedAt: null,
        },
      ],
      loadHrAdminIds: async () => ["hr-1", "adm-1"],
      markRequestEscalated: async (requestId, escalatedAt) => {
        const target = store.find((s) => s.id === requestId);
        if (!target || target.escalatedAt !== null) return false;
        target.escalatedAt = escalatedAt;
        return true;
      },
      recordApprovalHistory: recordHistorySpy,
      sendNotifications: sendNotifsSpy,
      writeAudit: writeAuditSpy,
    };

    // First sweep -> escalates only req-overdue
    const firstSweep = await runApprovalEscalationSweep(now, { deps });
    expect(firstSweep.scannedCount).toBe(2);
    expect(firstSweep.escalatedCount).toBe(1);
    expect(firstSweep.escalatedItems[0]?.requestId).toBe("req-overdue");
    expect(firstSweep.escalatedItems[0]?.effectiveApproverId).toBe(
      "lead-delegate",
    );
    expect(recordHistorySpy).toHaveBeenCalledTimes(1);
    expect(sendNotifsSpy).toHaveBeenCalledTimes(1);
    // Notifications sent to delegate, original lead, HR, and Admin
    const sentRecipients = sendNotifsSpy.mock.calls[0]?.[0].map(
      (n: { employeeId: string }) => n.employeeId,
    );
    expect(sentRecipients).toEqual(
      expect.arrayContaining(["lead-delegate", "lead-1", "hr-1", "adm-1"]),
    );
    expect(writeAuditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "APPROVAL_AUTO_ESCALATED",
        entityId: "req-overdue",
      }),
    );

    // Second sweep -> idempotent, 0 escalated
    const secondSweep = await runApprovalEscalationSweep(now, { deps });
    expect(secondSweep.escalatedCount).toBe(0);
    expect(recordHistorySpy).toHaveBeenCalledTimes(1);
    expect(writeAuditSpy).toHaveBeenCalledTimes(1);

    // CRON_SECRET guard tests
    expect(validateCronAuthorization(null, "my-secret")).toBe(false);
    expect(validateCronAuthorization("Bearer wrong", "my-secret")).toBe(false);
    expect(validateCronAuthorization("Bearer my-secret", "")).toBe(false);
    expect(validateCronAuthorization("Bearer my-secret", "my-secret")).toBe(
      true,
    );

    // API route 401 when CRON_SECRET missing or token invalid
    const reqNoAuth = new Request(
      "http://localhost/api/cron/escalate-approvals",
      { method: "GET" },
    );
    const resMissingSecret = await cronGetHandler(reqNoAuth);
    expect(resMissingSecret.status).toBe(401);

    process.env.CRON_SECRET = "super-secret-cron-token-2027";
    const reqBadToken = new Request(
      "http://localhost/api/cron/escalate-approvals",
      {
        method: "POST",
        headers: { authorization: "Bearer wrong-token" },
      },
    );
    const resBadToken = await cronPostHandler(reqBadToken);
    expect(resBadToken.status).toBe(401);

    // Valid token in DEMO_MODE=true returns safe dry-run with 0 DB calls
    process.env.DEMO_MODE = "true";
    const getDbSpy = vi.spyOn(dbModule, "getDb");
    const reqValidDemo = new Request(
      "http://localhost/api/cron/escalate-approvals",
      {
        method: "POST",
        headers: { authorization: "Bearer super-secret-cron-token-2027" },
      },
    );
    const resDemo = await cronPostHandler(reqValidDemo);
    expect(resDemo.status).toBe(200);
    const demoJson = (await resDemo.json()) as {
      ok: boolean;
      demoMode: boolean;
      dryRun: boolean;
      escalatedCount: number;
    };
    expect(demoJson.ok).toBe(true);
    expect(demoJson.demoMode).toBe(true);
    expect(demoJson.dryRun).toBe(true);
    expect(demoJson.escalatedCount).toBeGreaterThanOrEqual(1);
    expect(getDbSpy).not.toHaveBeenCalled();
  });

  // ==========================================================================
  // 5. Full DEMO_MODE=true Compatibility (0 DB calls)
  // ==========================================================================
  it("runs all v1.6 fixtures, actions, and escalation sweep in DEMO_MODE=true with 0 DB calls", async () => {
    process.env.DEMO_MODE = "true";
    const getDbSpy = vi.spyOn(dbModule, "getDb");

    // Verify required realistic fixtures
    expect(DEMO_ANNOUNCEMENTS.length).toBeGreaterThanOrEqual(4);
    expect(
      DEMO_ANNOUNCEMENTS.filter((a) => a.isPinned).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      DEMO_ANNOUNCEMENTS.filter((a) => a.requiresAcknowledgment).length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      DEMO_APPROVAL_RULES.every(
        (r) => r.escalationHours >= 1 && r.escalationHours <= 720,
      ),
    ).toBe(true);
    expect(
      DEMO_APPROVER_DELEGATIONS.some((d) => isDelegationActiveOnDate(d)),
    ).toBe(true);

    // Dashboard highlights max 2 items
    const empActor = getDemoSession("employee");
    const highlights = await getDashboardAnnouncementHighlights(empActor, 2);
    expect(highlights.items.length).toBeLessThanOrEqual(2);
    expect(highlights.items.length).toBeGreaterThan(0);

    // Admin actions: create, update, pin, archive announcements
    cookieJar.set(DEMO_ROLE_COOKIE, "admin");
    const created = await createAnnouncementAction({
      category: "sop",
      title: "SOP Uji Integrasi Demo",
      content: "Langkah operasional simulasi untuk pengujian tanpa database.",
      documentUrl: "https://docs.serak.id/sop/demo.pdf",
      targetDepartmentId: null,
      isPinned: true,
      requiresAcknowledgment: true,
      expiresAt: null,
    });
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(
        (
          await updateAnnouncementAction({
            id: created.data.id,
            category: "sop",
            title: "SOP Uji Integrasi Demo (Revisi)",
            content: "Langkah operasional simulasi versi revisi lengkap.",
            documentUrl: "https://docs.serak.id/sop/demo-v2.pdf",
            targetDepartmentId: null,
            isPinned: true,
            requiresAcknowledgment: true,
            expiresAt: null,
          })
        ).ok,
      ).toBe(true);

      expect(
        (
          await togglePinAnnouncementAction({
            id: created.data.id,
            isPinned: false,
          })
        ).ok,
      ).toBe(true);

      expect(
        (
          await archiveAnnouncementAction({
            id: created.data.id,
            isActive: false,
          })
        ).ok,
      ).toBe(true);
    }

    // Approval rules save by hr_ga & admin
    cookieJar.set(DEMO_ROLE_COOKIE, "hr_ga");
    const rulesForm = new FormData();
    for (const rt of ["permit", "overtime", "attendance_fix", "leave"]) {
      rulesForm.set(`warningHours_${rt}`, "2");
      rulesForm.set(`escalateHours_${rt}`, "24");
      rulesForm.set(`isActive_${rt}`, "on");
    }
    const rulesRes = await saveApprovalRulesAction({}, rulesForm);
    expect(rulesRes.ok).toBe(true);

    // Manual escalation sweep restricted to admin
    const deniedSweep = await triggerApprovalEscalationSweepAction();
    expect(deniedSweep.ok).toBe(false);

    cookieJar.set(DEMO_ROLE_COOKIE, "admin");
    const firstManualSweep = await triggerApprovalEscalationSweepAction();
    expect(firstManualSweep.ok).toBe(true);
    if (firstManualSweep.ok) {
      expect(firstManualSweep.data.escalatedCount).toBeGreaterThanOrEqual(1);
    }
    // Idempotent second sweep in demo mode
    const secondManualSweep = await triggerApprovalEscalationSweepAction();
    expect(secondManualSweep.ok).toBe(true);
    if (secondManualSweep.ok) {
      expect(secondManualSweep.data.escalatedCount).toBe(0);
    }

    // Revoke delegation in demo mode
    const revokeRes = await revokeApproverDelegationAction({
      delegationId: DEMO_APPROVER_DELEGATIONS[0]!.id,
    });
    expect(revokeRes.ok).toBe(true);

    expect(getDbSpy).not.toHaveBeenCalled();
  });
});
