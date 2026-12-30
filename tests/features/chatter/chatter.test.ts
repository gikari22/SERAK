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

import * as dbModule from "@/db";
import type { DbOrTx } from "@/db";
import {
  DEMO_ASSET_LOANS,
  DEMO_ASSETS,
  DEMO_EMPLOYEES,
  DEMO_HR_REQUESTS,
  DEMO_ROLE_COOKIE,
  DEMO_SIMULATED_ACTION_MESSAGE,
  DEMO_TICKETS,
  getDemoSession,
} from "@/shared/lib/demo";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/shared/lib/errors";
import {
  addRecordNoteAction,
  getRecordChatterAction,
} from "@/features/chatter/actions";
import {
  assertCanAccessChatterEntity,
  buildChatterTimeline,
  formatAuditActionSummary,
  listRecordChatter,
} from "@/features/chatter/queries";
import {
  addRecordNoteSchema,
  getRecordChatterSchema,
} from "@/features/chatter/schemas";
import {
  addRecordNote,
  enforceServerInternalFlag,
} from "@/features/chatter/service";
import type {
  ChatterActor,
  RawChatterAuditRecord,
  RawChatterNoteRecord,
} from "@/features/chatter/types";

const SAMPLE_UUID = "40000000-0000-4000-8000-000000000001";
const OTHER_UUID = "99999999-0000-4000-8000-000000000099";

describe("features/chatter — Activity Log & Record Chatter (v1.3)", () => {
  const originalDemoMode = process.env.DEMO_MODE;
  const originalPublicDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE;

  beforeEach(() => {
    cookieJar.clear();
    delete process.env.DEMO_MODE;
    delete process.env.NEXT_PUBLIC_DEMO_MODE;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cookieJar.clear();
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
  });

  describe("1. Zod Schema Validation", () => {
    it("validates getRecordChatterSchema for allowed entityType and UUID entityId", () => {
      for (const entityType of [
        "asset",
        "asset_loan",
        "request",
        "ticket",
        "employee",
      ] as const) {
        const res = getRecordChatterSchema.safeParse({
          entityType,
          entityId: SAMPLE_UUID,
        });
        expect(res.success).toBe(true);
      }

      expect(
        getRecordChatterSchema.safeParse({
          entityType: "invoice",
          entityId: SAMPLE_UUID,
        }).success,
      ).toBe(false);

      expect(
        getRecordChatterSchema.safeParse({
          entityType: "request",
          entityId: "bukan-uuid",
        }).success,
      ).toBe(false);
    });

    it("enforces body length 1..2000 characters (trimmed) and defaults isInternal to false", () => {
      expect(
        addRecordNoteSchema.safeParse({
          entityType: "ticket",
          entityId: SAMPLE_UUID,
          body: "",
        }).success,
      ).toBe(false);

      expect(
        addRecordNoteSchema.safeParse({
          entityType: "ticket",
          entityId: SAMPLE_UUID,
          body: "   \n\t  ",
        }).success,
      ).toBe(false);

      expect(
        addRecordNoteSchema.safeParse({
          entityType: "ticket",
          entityId: SAMPLE_UUID,
          body: "a".repeat(2001),
        }).success,
      ).toBe(false);

      const minValid = addRecordNoteSchema.safeParse({
        entityType: "ticket",
        entityId: SAMPLE_UUID,
        body: "  O  ",
      });
      expect(minValid.success).toBe(true);
      if (minValid.success) {
        expect(minValid.data.body).toBe("O");
        expect(minValid.data.isInternal).toBe(false);
      }

      const maxValid = addRecordNoteSchema.safeParse({
        entityType: "employee",
        entityId: SAMPLE_UUID,
        body: "x".repeat(2000),
        isInternal: true,
      });
      expect(maxValid.success).toBe(true);
      if (maxValid.success) {
        expect(maxValid.data.body).toHaveLength(2000);
        expect(maxValid.data.isInternal).toBe(true);
      }
    });

    it("throws ValidationError in listRecordChatter and addRecordNote when input fails schema validation", async () => {
      const adminActor = getDemoSession("admin");
      await expect(
        listRecordChatter(adminActor, "request", "invalid-uuid"),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        addRecordNote(adminActor, {
          entityType: "request",
          entityId: SAMPLE_UUID,
          body: "   ",
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe("2. Strict Anti-IDOR Authorization Matrix across Roles", () => {
    const whEmployee: ChatterActor = {
      id: "emp-wh-1",
      role: "employee",
      departmentId: "dept-wh",
    };
    const whLead: ChatterActor = {
      id: "lead-wh-1",
      role: "lead",
      departmentId: "dept-wh",
    };
    const hrGa: ChatterActor = {
      id: "hr-1",
      role: "hr_ga",
      departmentId: "dept-hrga",
    };
    const admin: ChatterActor = {
      id: "adm-1",
      role: "admin",
      departmentId: "dept-it",
    };

    it("throws NotFoundError when target entity does not exist", () => {
      expect(() => assertCanAccessChatterEntity(admin, null)).toThrow(
        NotFoundError,
      );
      expect(() => assertCanAccessChatterEntity(whEmployee, null)).toThrow(
        NotFoundError,
      );
    });

    it("allows all active roles to access public asset catalog items", () => {
      const assetTarget = { entityType: "asset" as const, id: "ast-1" };
      expect(() =>
        assertCanAccessChatterEntity(whEmployee, assetTarget),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(whLead, assetTarget),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(hrGa, assetTarget),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(admin, assetTarget),
      ).not.toThrow();
    });

    it("enforces anti-IDOR on asset_loan across employee, lead, hr_ga, and admin", () => {
      const ownLoan = {
        entityType: "asset_loan" as const,
        id: "loan-1",
        employeeId: "emp-wh-1",
        borrowerDepartmentId: "dept-wh",
        borrowerManagerId: "lead-wh-1",
      };
      const colleagueSameDeptLoan = {
        entityType: "asset_loan" as const,
        id: "loan-2",
        employeeId: "emp-wh-2",
        borrowerDepartmentId: "dept-wh",
        borrowerManagerId: "lead-wh-1",
      };
      const otherDeptLoan = {
        entityType: "asset_loan" as const,
        id: "loan-3",
        employeeId: "emp-ops-1",
        borrowerDepartmentId: "dept-ops",
        borrowerManagerId: "lead-ops-1",
      };

      // Employee: ONLY own loan
      expect(() =>
        assertCanAccessChatterEntity(whEmployee, ownLoan),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(whEmployee, colleagueSameDeptLoan),
      ).toThrow(ForbiddenError);
      expect(() =>
        assertCanAccessChatterEntity(whEmployee, otherDeptLoan),
      ).toThrow(ForbiddenError);

      // Lead: own & department member allowed; other dept denied
      expect(() =>
        assertCanAccessChatterEntity(whLead, colleagueSameDeptLoan),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(whLead, otherDeptLoan),
      ).toThrow(ForbiddenError);

      // HR/GA & Admin: all allowed
      expect(() =>
        assertCanAccessChatterEntity(hrGa, otherDeptLoan),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(admin, otherDeptLoan),
      ).not.toThrow();
    });

    it("enforces anti-IDOR on request across employee, lead, hr_ga, and admin", () => {
      const ownReq = {
        entityType: "request" as const,
        id: "req-1",
        requesterId: "emp-wh-1",
        departmentId: "dept-wh",
        currentLeadId: "lead-wh-1",
      };
      const sameDeptReq = {
        entityType: "request" as const,
        id: "req-2",
        requesterId: "emp-wh-2",
        departmentId: "dept-wh",
        currentLeadId: "lead-wh-1",
      };
      const otherDeptReq = {
        entityType: "request" as const,
        id: "req-3",
        requesterId: "emp-fin-1",
        departmentId: "dept-fin",
        currentLeadId: "lead-fin-1",
      };

      expect(() =>
        assertCanAccessChatterEntity(whEmployee, ownReq),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(whEmployee, sameDeptReq),
      ).toThrow(ForbiddenError);
      expect(() =>
        assertCanAccessChatterEntity(whEmployee, otherDeptReq),
      ).toThrow(ForbiddenError);

      expect(() =>
        assertCanAccessChatterEntity(whLead, sameDeptReq),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(whLead, otherDeptReq),
      ).toThrow(ForbiddenError);

      expect(() =>
        assertCanAccessChatterEntity(hrGa, otherDeptReq),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(admin, otherDeptReq),
      ).not.toThrow();
    });

    it("enforces anti-IDOR on ticket: employee only reporter/assignee, lead own/dept, HR/Admin all", () => {
      const reporterTicket = {
        entityType: "ticket" as const,
        id: "tkt-1",
        reporterId: "emp-wh-1",
        assigneeId: "emp-it-1",
        sourceDepartmentId: "dept-wh",
        targetDepartmentId: "dept-it",
      };
      const assigneeTicket = {
        entityType: "ticket" as const,
        id: "tkt-2",
        reporterId: "emp-ops-1",
        assigneeId: "emp-wh-1",
        sourceDepartmentId: "dept-ops",
        targetDepartmentId: "dept-wh",
      };
      const sameDeptUnrelatedTicket = {
        entityType: "ticket" as const,
        id: "tkt-3",
        reporterId: "emp-ops-1",
        assigneeId: "lead-wh-1",
        sourceDepartmentId: "dept-ops",
        targetDepartmentId: "dept-wh",
      };
      const otherDeptsTicket = {
        entityType: "ticket" as const,
        id: "tkt-4",
        reporterId: "emp-fin-1",
        assigneeId: "emp-ops-1",
        sourceDepartmentId: "dept-fin",
        targetDepartmentId: "dept-ops",
      };

      // Employee: reporter or assignee allowed; department-only without reporter/assignee DENIED
      expect(() =>
        assertCanAccessChatterEntity(whEmployee, reporterTicket),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(whEmployee, assigneeTicket),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(whEmployee, sameDeptUnrelatedTicket),
      ).toThrow(ForbiddenError);
      expect(() =>
        assertCanAccessChatterEntity(whEmployee, otherDeptsTicket),
      ).toThrow(ForbiddenError);

      // Lead: department ticket allowed; unrelated other-depts ticket DENIED
      expect(() =>
        assertCanAccessChatterEntity(whLead, sameDeptUnrelatedTicket),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(whLead, otherDeptsTicket),
      ).toThrow(ForbiddenError);

      // HR/GA & Admin: all allowed
      expect(() =>
        assertCanAccessChatterEntity(hrGa, otherDeptsTicket),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(admin, otherDeptsTicket),
      ).not.toThrow();
    });

    it("enforces anti-IDOR on employee record across roles", () => {
      const ownEmp = {
        entityType: "employee" as const,
        id: "emp-wh-1",
        departmentId: "dept-wh",
        managerId: "lead-wh-1",
      };
      const sameDeptEmp = {
        entityType: "employee" as const,
        id: "emp-wh-2",
        departmentId: "dept-wh",
        managerId: "lead-wh-1",
      };
      const otherDeptEmp = {
        entityType: "employee" as const,
        id: "emp-ops-1",
        departmentId: "dept-ops",
        managerId: "lead-ops-1",
      };

      expect(() =>
        assertCanAccessChatterEntity(whEmployee, ownEmp),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(whEmployee, sameDeptEmp),
      ).toThrow(ForbiddenError);
      expect(() =>
        assertCanAccessChatterEntity(whLead, sameDeptEmp),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(whLead, otherDeptEmp),
      ).toThrow(ForbiddenError);
      expect(() =>
        assertCanAccessChatterEntity(hrGa, otherDeptEmp),
      ).not.toThrow();
      expect(() =>
        assertCanAccessChatterEntity(admin, otherDeptEmp),
      ).not.toThrow();
    });
  });

  describe("3. Internal Note Masking, Server Coercion & Unified Timeline Merging", () => {
    it("forces isInternal = false on server for employee and lead roles", () => {
      expect(enforceServerInternalFlag("employee", true)).toBe(false);
      expect(enforceServerInternalFlag("employee", false)).toBe(false);
      expect(enforceServerInternalFlag("lead", true)).toBe(false);
      expect(enforceServerInternalFlag("lead", false)).toBe(false);
      expect(enforceServerInternalFlag("hr_ga", true)).toBe(true);
      expect(enforceServerInternalFlag("hr_ga", false)).toBe(false);
      expect(enforceServerInternalFlag("admin", true)).toBe(true);
      expect(enforceServerInternalFlag("admin", false)).toBe(false);
    });

    it("merges audit logs and notes chronologically with WIB timestamps and masks isInternal for non-HR/Admin", () => {
      const audits: RawChatterAuditRecord[] = [
        {
          id: 102n,
          entityType: "hr_request",
          entityId: SAMPLE_UUID,
          action: "HR_REQUEST_APPROVED_L1",
          actorEmployeeId: "emp-lead",
          actorNik: "SPV001",
          actorName: "Supervisor Gudang",
          actorRole: "lead",
          beforeData: { status: "waiting_lead" },
          afterData: { status: "pending_hr", note: "Shift aman." },
          createdAt: "2026-12-27T05:30:00.000Z",
        },
        {
          id: 101n,
          entityType: "hr_request",
          entityId: SAMPLE_UUID,
          action: "HR_REQUEST_SUBMITTED",
          actorEmployeeId: "emp-kry",
          actorNik: "KRY001",
          actorName: "Operator Gudang",
          actorRole: "employee",
          beforeData: null,
          afterData: { requestNo: "SPL/2026/0001" },
          createdAt: "2026-12-27T04:00:00.000Z",
        },
      ];

      const notes: RawChatterNoteRecord[] = [
        {
          id: "91000000-0000-4000-8000-000000000002",
          entityType: "request",
          entityId: SAMPLE_UUID,
          authorId: "emp-hr",
          authorNik: "HRG001",
          authorName: "Staf HR & GA",
          authorRole: "hr_ga",
          body: "Catatan internal payroll HR.",
          isInternal: true,
          createdAt: "2026-12-27T06:00:00.000Z",
        },
        {
          id: "91000000-0000-4000-8000-000000000001",
          entityType: "request",
          entityId: SAMPLE_UUID,
          authorId: "emp-kry",
          authorNik: "KRY001",
          authorName: "Operator Gudang",
          authorRole: "employee",
          body: "Lampiran jadwal sudah diunggah.",
          isInternal: false,
          createdAt: "2026-12-27T04:30:00.000Z",
        },
      ];

      // Employee viewer: internal HR note MUST be masked
      const empTimeline = buildChatterTimeline({
        entityType: "request",
        entityId: SAMPLE_UUID,
        viewerRole: "employee",
        notes,
        audits,
      });

      expect(empTimeline).toHaveLength(3);
      expect(empTimeline.map((i) => i.kind)).toEqual(["audit", "note", "audit"]);
      expect(
        empTimeline.some((i) => i.kind === "note" && i.isInternal),
      ).toBe(false);
      expect(empTimeline[0]?.createdAtWib).toContain("WIB");
      if (empTimeline[0]?.kind === "audit") {
        expect(empTimeline[0].actionLabel).toContain("Mengirim pengajuan HR");
        expect(empTimeline[0].actorRoleLabel).toBe("Karyawan");
      }

      // Lead viewer: internal HR note MUST also be masked
      const leadTimeline = buildChatterTimeline({
        entityType: "request",
        entityId: SAMPLE_UUID,
        viewerRole: "lead",
        notes,
        audits,
      });
      expect(leadTimeline).toHaveLength(3);
      expect(
        leadTimeline.some((i) => i.kind === "note" && i.isInternal),
      ).toBe(false);

      // HR/GA viewer: sees all 4 items including internal note in chronological order
      const hrTimeline = buildChatterTimeline({
        entityType: "request",
        entityId: SAMPLE_UUID,
        viewerRole: "hr_ga",
        notes,
        audits,
      });
      expect(hrTimeline).toHaveLength(4);
      expect(hrTimeline.map((i) => i.kind)).toEqual([
        "audit",
        "note",
        "audit",
        "note",
      ]);
      const lastItem = hrTimeline[3];
      expect(lastItem?.kind).toBe("note");
      if (lastItem?.kind === "note") {
        expect(lastItem.isInternal).toBe(true);
        expect(lastItem.body).toBe("Catatan internal payroll HR.");
      }
    });

    it("redacts sensitive exitReason on employee offboarding audit summary for non-HR/Admin", () => {
      const forLead = formatAuditActionSummary(
        "EMPLOYEE_OFFBOARD",
        { status: "active" },
        { status: "terminated", exitReason: "Pelanggaran disiplin berat" },
        "lead",
      );
      expect(forLead.detailText).toBeNull();

      const forHr = formatAuditActionSummary(
        "EMPLOYEE_OFFBOARD",
        { status: "active" },
        { status: "terminated", exitReason: "Pelanggaran disiplin berat" },
        "hr_ga",
      );
      expect(forHr.detailText).toBe("Pelanggaran disiplin berat");
    });

    it("executes addRecordNote with mocked DbOrTx executor and forces isInternal = false for lead", async () => {
      const leadSession = getDemoSession("lead");
      const targetAssetId = DEMO_ASSETS[0]!.id;
      let capturedValues: Record<string, unknown> | null = null;

      const fakeExecutor = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [{ id: targetAssetId }],
            }),
          }),
        }),
        insert: () => ({
          values: (vals: Record<string, unknown>) => {
            capturedValues = vals;
            return {
              returning: async () => [
                {
                  id: "92000000-0000-4000-8000-000000000001",
                  entityType: vals.entityType,
                  entityId: vals.entityId,
                  authorId: vals.authorId,
                  body: vals.body,
                  isInternal: vals.isInternal,
                  createdAt: new Date("2026-12-30T03:00:00.000Z"),
                },
              ],
            };
          },
        }),
      } as unknown as DbOrTx;

      const noteItem = await addRecordNote(
        leadSession,
        {
          entityType: "asset",
          entityId: targetAssetId,
          body: "  Pengecekan fisik unit di gudang selesai.  ",
          isInternal: true, // Forged true by Lead -> must become false
        },
        fakeExecutor,
      );

      expect(capturedValues).toMatchObject({
        entityType: "asset",
        entityId: targetAssetId,
        authorId: leadSession.id,
        body: "Pengecekan fisik unit di gudang selesai.",
        isInternal: false,
      });
      expect(noteItem.isInternal).toBe(false);
      expect(noteItem.kind).toBe("note");
      expect(noteItem.createdAtWib).toContain("WIB");
    });
  });

  describe("4. DEMO_MODE=true End-to-End (0 DB Calls & Server Actions)", () => {
    it("serves realistic chatter fixtures across all 5 entity types with strict anti-IDOR, internal masking, and 0 DB calls", async () => {
      process.env.DEMO_MODE = "true";
      const getDbSpy = vi.spyOn(dbModule, "getDb");

      const empActor = getDemoSession("employee"); // KRY001 (WH)
      const leadActor = getDemoSession("lead"); // SPV001 (WH)
      const hrActor = getDemoSession("hr_ga"); // HRG001 (HRGA)
      const adminActor = getDemoSession("admin"); // ADM001 (IT)

      // 1. Public asset AST-IT-001 has both public note and internal HR note
      const assetWithInternalId = DEMO_ASSETS.find(
        (a) => a.code === "AST-IT-001",
      )!.id;
      const empAssetChatter = await listRecordChatter(
        empActor,
        "asset",
        assetWithInternalId,
      );
      const hrAssetChatter = await listRecordChatter(
        hrActor,
        "asset",
        assetWithInternalId,
      );
      expect(empAssetChatter.length).toBeGreaterThan(0);
      expect(
        empAssetChatter.some((i) => i.kind === "note" && i.isInternal),
      ).toBe(false);
      expect(
        hrAssetChatter.some((i) => i.kind === "note" && i.isInternal),
      ).toBe(true);

      // 2. Asset loan PINJ/2026/0003 belongs to KRY001; PINJ/2026/0001 belongs to KRY005 (OPS)
      const kry001Loan = DEMO_ASSET_LOANS.find(
        (l) => l.loanNo === "PINJ/2026/0003",
      )!;
      const opsLoan = DEMO_ASSET_LOANS.find(
        (l) => l.loanNo === "PINJ/2026/0001",
      )!;
      const empLoanTimeline = await listRecordChatter(
        empActor,
        "asset_loan",
        kry001Loan.id,
      );
      expect(empLoanTimeline.some((i) => i.kind === "audit")).toBe(true);
      expect(empLoanTimeline.some((i) => i.kind === "note")).toBe(true);
      expect(
        empLoanTimeline.some((i) => i.kind === "note" && i.isInternal),
      ).toBe(false);

      await expect(
        listRecordChatter(empActor, "asset_loan", opsLoan.id),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(
        listRecordChatter(leadActor, "asset_loan", opsLoan.id),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(
        (await listRecordChatter(hrActor, "asset_loan", opsLoan.id)).length,
      ).toBeGreaterThan(0);

      // 3. HR Request: CUTI/2026/0002 belongs to KRY007 (WH, colleague of KRY001)
      const whColleagueReq = DEMO_HR_REQUESTS.find(
        (r) => r.requestNo === "CUTI/2026/0002",
      )!;
      await expect(
        listRecordChatter(empActor, "request", whColleagueReq.id),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(
        (await listRecordChatter(leadActor, "request", whColleagueReq.id))
          .length,
      ).toBeGreaterThan(0);

      // 4. Ticket: TKT/2026/0001 (reporter KRY001) vs TKT/2026/0006 (OPS->WH, assignee SPV001, not KRY001) vs TKT/2026/0010 (OPS->FIN)
      const ownTicket = DEMO_TICKETS.find(
        (t) => t.ticketNo === "TKT/2026/0001",
      )!;
      const whDeptOnlyTicket = DEMO_TICKETS.find(
        (t) => t.ticketNo === "TKT/2026/0006",
      )!;
      const finTicket = DEMO_TICKETS.find(
        (t) => t.ticketNo === "TKT/2026/0010",
      )!;

      expect(
        (await listRecordChatter(empActor, "ticket", ownTicket.id)).length,
      ).toBeGreaterThan(0);
      await expect(
        listRecordChatter(empActor, "ticket", whDeptOnlyTicket.id),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(
        (await listRecordChatter(leadActor, "ticket", whDeptOnlyTicket.id))
          .length,
      ).toBeGreaterThan(0);
      await expect(
        listRecordChatter(leadActor, "ticket", finTicket.id),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(
        (await listRecordChatter(adminActor, "ticket", finTicket.id)).length,
      ).toBeGreaterThan(0);

      // 5. Employee record: KRY015 (resigned OPS)
      const opsEmployee = DEMO_EMPLOYEES.find((e) => e.nik === "KRY015")!;
      await expect(
        listRecordChatter(empActor, "employee", opsEmployee.id),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(
        listRecordChatter(leadActor, "employee", opsEmployee.id),
      ).rejects.toBeInstanceOf(ForbiddenError);
      const hrEmpChatter = await listRecordChatter(
        hrActor,
        "employee",
        opsEmployee.id,
      );
      expect(hrEmpChatter.some((i) => i.kind === "note" && i.isInternal)).toBe(
        true,
      );

      // Non-existent UUID throws NotFoundError
      await expect(
        listRecordChatter(adminActor, "asset", OTHER_UUID),
      ).rejects.toBeInstanceOf(NotFoundError);

      expect(getDbSpy).not.toHaveBeenCalled();
    });

    it("handles getRecordChatterAction and addRecordNoteAction in DEMO_MODE=true with simulated feedback and 0 DB calls", async () => {
      process.env.DEMO_MODE = "true";
      const getDbSpy = vi.spyOn(dbModule, "getDb");

      const ownReq = DEMO_HR_REQUESTS.find(
        (r) => r.requestNo === "IZIN/2026/0001",
      )!;
      const otherReq = DEMO_HR_REQUESTS.find(
        (r) => r.requestNo === "ABS/2026/0001",
      )!;

      // Unauthenticated -> fails safely
      const unauthRes = await getRecordChatterAction({
        entityType: "request",
        entityId: ownReq.id,
      });
      expect(unauthRes.ok).toBe(false);

      // Authenticated as employee
      cookieJar.set(DEMO_ROLE_COOKIE, "employee");
      const getRes = await getRecordChatterAction({
        entityType: "request",
        entityId: ownReq.id,
      });
      expect(getRes.ok).toBe(true);
      if (getRes.ok) {
        expect(
          getRes.data.every((i) => i.kind === "audit" || !i.isInternal),
        ).toBe(true);
      }

      // Employee attempting IDOR write on another employee's request -> blocked
      const idorWriteRes = await addRecordNoteAction({
        entityType: "request",
        entityId: otherReq.id,
        body: "Mencoba menulis ke dokumen orang lain",
      });
      expect(idorWriteRes.ok).toBe(false);

      // Employee forging isInternal: true on own request -> coerced to false + simulated message
      const empNoteRes = await addRecordNoteAction({
        entityType: "request",
        entityId: ownReq.id,
        body: "Mohon izin berangkat ke Satpas pagi ini.",
        isInternal: true,
      });
      expect(empNoteRes.ok).toBe(true);
      if (empNoteRes.ok) {
        expect(empNoteRes.message).toBe(DEMO_SIMULATED_ACTION_MESSAGE);
        expect(empNoteRes.data.kind).toBe("note");
        expect(empNoteRes.data.isInternal).toBe(false);
        expect(empNoteRes.data.actorRole).toBe("employee");
      }

      // Authenticated as HR/GA -> allowed to post internal note
      cookieJar.set(DEMO_ROLE_COOKIE, "hr_ga");
      const hrNoteRes = await addRecordNoteAction({
        entityType: "request",
        entityId: otherReq.id,
        body: "Catatan verifikasi internal HR.",
        isInternal: true,
      });
      expect(hrNoteRes.ok).toBe(true);
      if (hrNoteRes.ok) {
        expect(hrNoteRes.message).toBe(DEMO_SIMULATED_ACTION_MESSAGE);
        expect(hrNoteRes.data.isInternal).toBe(true);
        expect(hrNoteRes.data.actorRole).toBe("hr_ga");
      }

      expect(getDbSpy).not.toHaveBeenCalled();
    });
  });
});
