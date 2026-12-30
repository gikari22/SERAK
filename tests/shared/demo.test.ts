import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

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

const redirectTargets: string[] = [];
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    redirectTargets.push(url);
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

import * as dbModule from "@/db";
import * as authModule from "@/shared/lib/auth";
import { AuthError, ForbiddenError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  DEMO_ACCOUNTS,
  DEMO_APPROVER_DELEGATIONS,
  DEMO_ASSET_CATEGORIES,
  DEMO_ASSET_LOANS,
  DEMO_ASSETS,
  DEMO_DEPARTMENTS,
  DEMO_EMPLOYEES,
  DEMO_HR_REQUESTS,
  DEMO_NOTIFICATIONS,
  DEMO_ROLE_CARDS,
  DEMO_ROLE_COOKIE,
  DEMO_SIMULATED_ACTION_MESSAGE,
  DEMO_TICKETS,
  getDemoCookieOptions,
  getDemoSession,
  isDemoMode,
  parseDemoRole,
  parseDemoRoleFromCookieHeader,
} from "@/shared/lib/demo";
import {
  listAssetCatalog,
  listAssetCategories,
  listAssetLoans,
} from "@/features/assets/queries";
import {
  borrowAssetAction,
  createAssetAction,
  returnAssetAction,
  updateAssetAction,
} from "@/features/assets/actions";
import {
  getMyLeaveBalance,
  listHrRequests,
  listTeamLeaveCalendar,
} from "@/features/requests/queries";
import {
  cancelHrRequestAction,
  createHrRequestAction,
  submitDraftHrRequestAction,
} from "@/features/requests/actions";
import {
  listApprovalDepartments,
  listApprovalQueue,
  listApproverDelegations,
  listDelegateCandidates,
} from "@/features/approvals/queries";
import {
  approveHrRequestAction,
  createApproverDelegationAction,
  rejectHrRequestAction,
  revokeApproverDelegationAction,
} from "@/features/approvals/actions";
import {
  getTicketSlaHours,
  listTicketAssigneeOptions,
  listTicketDepartmentOptions,
  listTickets,
} from "@/features/tickets/queries";
import {
  addTicketCommentAction,
  createTicketAction,
  updateTicketAction,
} from "@/features/tickets/actions";
import {
  getEmployeeDetailWithHistory,
  listActiveDepartments,
  listEmployees,
} from "@/features/employees/queries";
import {
  changeEmployeeStatusAction,
  commitCsvImportAction,
  createEmployeeAction,
  reactivateOrRehireAction,
  resetEmployeePasswordAction,
  updateEmployeeAction,
} from "@/features/employees/actions";
import { getAdminSettingsBundle } from "@/features/settings/queries";
import {
  resetAssetCategoryOverrideAction,
  saveApprovalRulesAction,
  saveAssetCategoryOverrideAction,
  saveAssetPolicyAction,
  saveTicketSlaAction,
} from "@/features/settings/actions";
import { listRecentNotifications } from "@/shared/lib/notifications";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/notifications/actions";
import {
  changePasswordAction,
  demoLoginAction,
  logoutAction,
} from "@/features/auth/actions";

const uuidValidator = z.string().uuid();

describe("shared/lib/demo & sandbox mode", () => {
  const originalDemoMode = process.env.DEMO_MODE;
  const originalPublicDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE;

  beforeEach(() => {
    cookieJar.clear();
    redirectTargets.length = 0;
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

  it("evaluates isDemoMode() accurately for server and client env flags", () => {
    expect(isDemoMode({})).toBe(false);
    expect(isDemoMode({ DEMO_MODE: "false" })).toBe(false);
    expect(isDemoMode({ NEXT_PUBLIC_DEMO_MODE: "false" })).toBe(false);
    expect(isDemoMode({ DEMO_MODE: "true" })).toBe(true);
    expect(isDemoMode({ DEMO_MODE: " TRUE " })).toBe(true);
    expect(isDemoMode({ NEXT_PUBLIC_DEMO_MODE: "true" })).toBe(true);
    expect(
      isDemoMode({ DEMO_MODE: "false", NEXT_PUBLIC_DEMO_MODE: "true" }),
    ).toBe(false);

    expect(isDemoMode()).toBe(false);
    process.env.DEMO_MODE = "true";
    expect(isDemoMode()).toBe(true);
    process.env.DEMO_MODE = "false";
    expect(isDemoMode()).toBe(false);
  });

  it("parses serak_demo_role cookie safely and builds HttpOnly cookie options", () => {
    expect(DEMO_ROLE_COOKIE).toBe("serak_demo_role");
    expect(parseDemoRole("employee")).toBe("employee");
    expect(parseDemoRole("lead")).toBe("lead");
    expect(parseDemoRole("hr_ga")).toBe("hr_ga");
    expect(parseDemoRole("admin")).toBe("admin");
    expect(parseDemoRole("superadmin")).toBeNull();
    expect(parseDemoRole("")).toBeNull();
    expect(parseDemoRole(null)).toBeNull();

    expect(
      parseDemoRoleFromCookieHeader("other=1; serak_demo_role=hr_ga; foo=bar"),
    ).toBe("hr_ga");
    expect(
      parseDemoRoleFromCookieHeader("serak_demo_role=invalid_role"),
    ).toBeNull();
    expect(parseDemoRoleFromCookieHeader(null)).toBeNull();

    const opts = getDemoCookieOptions(true);
    expect(opts.httpOnly).toBe(true);
    expect(opts.sameSite).toBe("lax");
    expect(opts.path).toBe("/");
    expect(opts.secure).toBe(true);
  });

  it("provides consistent realistic fixtures with valid UUIDs across all domains", () => {
    // 5 required departments
    const deptCodes = DEMO_DEPARTMENTS.map((d) => d.code);
    expect(deptCodes).toEqual(
      expect.arrayContaining(["IT", "HRGA", "WH", "OPS", "FIN"]),
    );
    expect(DEMO_DEPARTMENTS).toHaveLength(5);
    for (const dept of DEMO_DEPARTMENTS) {
      expect(uuidValidator.safeParse(dept.id).success).toBe(true);
    }

    // 4 demo accounts & 1-click login cards
    expect(DEMO_ROLE_CARDS.map((c) => c.role)).toEqual([
      "employee",
      "lead",
      "hr_ga",
      "admin",
    ]);
    for (const role of ["employee", "lead", "hr_ga", "admin"] as const) {
      const session = getDemoSession(role);
      expect(session.role).toBe(role);
      expect(session.status).toBe("active");
      expect(session.mustChangePassword).toBe(false);
      expect(uuidValidator.safeParse(session.id).success).toBe(true);
      expect(
        DEMO_DEPARTMENTS.some((d) => d.id === session.departmentId),
      ).toBe(true);
      expect(DEMO_ACCOUNTS[role].nik).toBe(session.nik);
    }

    // Employees, assets, loans
    expect(DEMO_EMPLOYEES.length).toBeGreaterThanOrEqual(14);
    const contractTypes = new Set(DEMO_EMPLOYEES.map((e) => e.contractType));
    expect(Array.from(contractTypes)).toEqual(
      expect.arrayContaining(["pkwtt", "pkwt", "harian_lepas"]),
    );
    expect(DEMO_EMPLOYEES.map((e) => e.nik)).toEqual(
      expect.arrayContaining(["HL001", "HL002"]),
    );
    expect(DEMO_ASSET_CATEGORIES.length).toBeGreaterThanOrEqual(3);
    expect(DEMO_ASSETS.length).toBeGreaterThanOrEqual(6);
    expect(DEMO_ASSET_LOANS.length).toBeGreaterThanOrEqual(4);
    for (const asset of DEMO_ASSETS) {
      expect(uuidValidator.safeParse(asset.id).success).toBe(true);
      expect(uuidValidator.safeParse(asset.categoryId).success).toBe(true);
    }
    for (const loan of DEMO_ASSET_LOANS) {
      expect(uuidValidator.safeParse(loan.id).success).toBe(true);
      expect(DEMO_ASSETS.some((a) => a.id === loan.assetId)).toBe(true);
      expect(DEMO_EMPLOYEES.some((e) => e.id === loan.employeeId)).toBe(true);
    }

    // HR Requests covering CUTI / IZIN / SPL / ABS
    const docPrefixes = new Set(
      DEMO_HR_REQUESTS.map((r) => r.requestNo.split("/")[0]),
    );
    expect(Array.from(docPrefixes)).toEqual(
      expect.arrayContaining(["CUTI", "IZIN", "SPL", "ABS"]),
    );
    for (const req of DEMO_HR_REQUESTS) {
      expect(uuidValidator.safeParse(req.id).success).toBe(true);
    }

    // Delegations, Tickets, Notifications
    expect(DEMO_APPROVER_DELEGATIONS.length).toBeGreaterThanOrEqual(1);
    expect(DEMO_TICKETS.length).toBeGreaterThanOrEqual(5);
    for (const ticket of DEMO_TICKETS) {
      expect(uuidValidator.safeParse(ticket.id).success).toBe(true);
    }
    for (const role of ["employee", "lead", "hr_ga", "admin"] as const) {
      const accountId = DEMO_ACCOUNTS[role].id;
      expect(
        DEMO_NOTIFICATIONS.some((n) => n.employeeId === accountId),
      ).toBe(true);
    }
  });

  it("returns demo session from requireActiveEmployee() without touching DB or Better Auth", async () => {
    process.env.DEMO_MODE = "true";
    const getDbSpy = vi.spyOn(dbModule, "getDb");
    const getAuthSpy = vi.spyOn(authModule, "getAuth");

    // Missing cookie -> 401 AuthError
    await expect(
      requireActiveEmployee({ headers: new Headers() }),
    ).rejects.toBeInstanceOf(AuthError);

    // Valid cookie for each of the 4 roles
    for (const role of ["employee", "lead", "hr_ga", "admin"] as const) {
      const session = await requireActiveEmployee({
        headers: new Headers({ cookie: `${DEMO_ROLE_COOKIE}=${role}` }),
      });
      expect(session.role).toBe(role);
      expect(session.status).toBe("active");
      expect(session.mustChangePassword).toBe(false);
    }

    // Role enforcement still works in demo mode
    await expect(
      requireActiveEmployee({
        roles: ["admin"],
        headers: new Headers({ cookie: `${DEMO_ROLE_COOKIE}=employee` }),
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(getDbSpy).not.toHaveBeenCalled();
    expect(getAuthSpy).not.toHaveBeenCalled();

    // Hard circuit-breaker: direct getDb() throws when DEMO_MODE=true
    expect(() => dbModule.getDb()).toThrow(/DEMO_MODE=true/);
  });

  it("handles 1-click demoLoginAction, simulated changePasswordAction, and logoutAction via serak_demo_role cookie", async () => {
    process.env.DEMO_MODE = "true";
    const getAuthSpy = vi.spyOn(authModule, "getAuth");

    for (const role of ["employee", "lead", "hr_ga", "admin"] as const) {
      const form = new FormData();
      form.set("role", role);
      await expect(demoLoginAction(form)).rejects.toThrow(
        "NEXT_REDIRECT:/dashboard",
      );
      expect(cookieJar.get(DEMO_ROLE_COOKIE)).toBe(role);

      const active = await requireActiveEmployee();
      expect(active.role).toBe(role);
    }

    const badPassForm = new FormData();
    badPassForm.set("currentPassword", "OldPass123");
    badPassForm.set("newPassword", "short");
    badPassForm.set("confirmPassword", "short");
    expect((await changePasswordAction({}, badPassForm)).error).toBeTruthy();

    const goodPassForm = new FormData();
    goodPassForm.set("currentPassword", "OldPass123");
    goodPassForm.set("newPassword", "NewPass2026");
    goodPassForm.set("confirmPassword", "NewPass2026");
    expect(await changePasswordAction({}, goodPassForm)).toEqual({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    await expect(logoutAction()).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(cookieJar.has(DEMO_ROLE_COOKIE)).toBe(false);
    expect(getAuthSpy).not.toHaveBeenCalled();
  });

  it("serves read queries from fixtures with RBAC/anti-IDOR filtering and zero DB calls", async () => {
    process.env.DEMO_MODE = "true";
    const getDbSpy = vi.spyOn(dbModule, "getDb");

    const empActor = getDemoSession("employee");
    const leadActor = getDemoSession("lead");
    const hrActor = getDemoSession("hr_ga");
    const adminActor = getDemoSession("admin");

    // Assets & Loans
    const categories = await listAssetCategories();
    const catalog = await listAssetCatalog();
    const empLoans = await listAssetLoans({ employeeId: empActor.id });
    const allLoans = await listAssetLoans();
    expect(categories.length).toBeGreaterThan(0);
    expect(catalog.length).toBeGreaterThan(0);
    expect(empLoans.every((l) => l.employeeId === empActor.id)).toBe(true);
    expect(allLoans.length).toBeGreaterThan(empLoans.length);

    // HR Requests anti-IDOR
    const empRequests = await listHrRequests(empActor);
    const leadRequests = await listHrRequests(leadActor);
    const hrRequests = await listHrRequests(hrActor);
    expect(empRequests.every((r) => r.requesterId === empActor.id)).toBe(true);
    expect(hrRequests.length).toBeGreaterThan(empRequests.length);
    expect(leadRequests.length).toBeGreaterThanOrEqual(empRequests.length);

    const balance = await getMyLeaveBalance(empActor.id, 2026);
    expect(balance.quotaDays).toBeGreaterThan(0);
    const teamCal = await listTeamLeaveCalendar(empActor);
    expect(teamCal.length).toBeGreaterThan(0);

    // Approvals anti-IDOR
    const leadQueue = await listApprovalQueue(leadActor);
    const hrQueue = await listApprovalQueue(hrActor);
    expect(hrQueue.length).toBeGreaterThan(leadQueue.length);
    expect(
      leadQueue.every((item) => item.currentLeadName === leadActor.fullName),
    ).toBe(true);
    expect((await listApproverDelegations(leadActor)).length).toBeGreaterThan(0);
    expect(
      (await listDelegateCandidates(leadActor.id)).every(
        (c) => c.id !== leadActor.id,
      ),
    ).toBe(true);
    expect(await listApprovalDepartments()).toHaveLength(5);

    // Tickets anti-IDOR
    const empTickets = await listTickets(empActor);
    const adminTickets = await listTickets(adminActor);
    expect(adminTickets.length).toBeGreaterThan(empTickets.length);
    expect(
      empTickets.every(
        (t) =>
          t.reporterId === empActor.id ||
          t.assigneeId === empActor.id ||
          t.targetDepartmentId === empActor.departmentId,
      ),
    ).toBe(true);
    expect(await listTicketDepartmentOptions()).toHaveLength(5);
    expect((await listTicketAssigneeOptions()).length).toBeGreaterThan(0);
    expect((await getTicketSlaHours()).urgent).toBeGreaterThan(0);

    // Employees, Settings, Notifications
    expect(await listActiveDepartments()).toHaveLength(5);
    const allEmployees = await listEmployees();
    expect(allEmployees.length).toBeGreaterThanOrEqual(8);
    const detail = await getEmployeeDetailWithHistory(empActor.id);
    expect(detail?.employee.nik).toBe(empActor.nik);

    const settingsBundle = await getAdminSettingsBundle();
    expect(settingsBundle.approvalRules).toHaveLength(4);
    expect(settingsBundle.assetCategories.length).toBeGreaterThan(0);

    const empNotifs = await listRecentNotifications(empActor.id, 10);
    expect(empNotifs.length).toBeGreaterThan(0);

    expect(getDbSpy).not.toHaveBeenCalled();
  });

  it("validates inputs and simulates write actions across all features with zero DB calls", async () => {
    process.env.DEMO_MODE = "true";
    const getDbSpy = vi.spyOn(dbModule, "getDb");

    const availableAsset = DEMO_ASSETS.find((a) => a.status === "tersedia")!;
    const activeLoan = DEMO_ASSET_LOANS.find(
      (l) => l.status === "dipinjam" || l.status === "terlambat",
    )!;
    const draftReq = DEMO_HR_REQUESTS.find((r) => r.status === "draft")!;
    const waitingReq = DEMO_HR_REQUESTS.find(
      (r) => r.status === "waiting_lead",
    )!;
    const firstDept = DEMO_DEPARTMENTS[0]!;
    const firstTicket = DEMO_TICKETS[0]!;
    const firstDelegation = DEMO_APPROVER_DELEGATIONS[0]!;

    // 1. Assets actions (as admin)
    cookieJar.set(DEMO_ROLE_COOKIE, "admin");
    expect(await createAssetAction({ code: "A", name: "" })).toMatchObject({
      ok: false,
    });
    expect(
      await createAssetAction({
        code: "AST-DEMO-99",
        name: "Scanner Uji Demo",
        categoryId: availableAsset.categoryId,
      }),
    ).toEqual({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });
    expect(
      await updateAssetAction({
        id: availableAsset.id,
        code: availableAsset.code,
        name: availableAsset.name,
        categoryId: availableAsset.categoryId,
        status: "tersedia",
      }),
    ).toEqual({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });
    expect(
      await borrowAssetAction({
        assetId: availableAsset.id,
        dateBorrow: "2026-12-29",
        dateDue: "2026-12-31",
      }),
    ).toEqual({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });
    expect(
      await returnAssetAction({
        loanId: activeLoan.id,
        dateReturn: "2026-12-29",
        markAsDamaged: false,
      }),
    ).toEqual({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    // 2. Requests actions (as employee owner of draftReq)
    cookieJar.set(DEMO_ROLE_COOKIE, "employee");
    expect(
      await createHrRequestAction({
        payload: {
          kind: "permit",
          permitCategory: "urusan_pribadi",
          date: "2026-12-30",
          startTime: "08:00",
          endTime: "10:00",
          reason: "x", // invalid: < 5 chars
        },
        saveAsDraft: false,
      }),
    ).toMatchObject({ ok: false });

    expect(
      await createHrRequestAction({
        payload: {
          kind: "permit",
          permitCategory: "urusan_pribadi",
          date: "2026-12-30",
          startTime: "08:00",
          endTime: "10:00",
          reason: "Mengurus dokumen kependudukan",
        },
        saveAsDraft: false,
      }),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });
    expect(
      await submitDraftHrRequestAction({ requestId: draftReq.id }),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });
    expect(
      await cancelHrRequestAction({ requestId: waitingReq.id }),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    // 3. Approvals actions (as lead / hr_ga)
    cookieJar.set(DEMO_ROLE_COOKIE, "lead");
    expect(
      await rejectHrRequestAction({
        requestId: waitingReq.id,
        reason: "no", // invalid: < 5 chars
      }),
    ).toMatchObject({ ok: false });
    expect(
      await approveHrRequestAction({ requestId: waitingReq.id }),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });
    expect(
      await rejectHrRequestAction({
        requestId: waitingReq.id,
        reason: "Jadwal opname membutuhkan personel lengkap",
      }),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });
    expect(
      await createApproverDelegationAction({
        delegateId: DEMO_ACCOUNTS.hr_ga.id,
        startDate: "2026-12-29",
        endDate: "2026-12-31",
      }),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });
    expect(
      await revokeApproverDelegationAction({
        delegationId: firstDelegation.id,
      }),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    // 4. Tickets actions
    expect(
      await createTicketAction({
        targetDepartmentId: firstDept.id,
        category: "IT",
        priority: "medium",
        title: "Pendek",
        description: "terlalu", // invalid: < 10 chars
      }),
    ).toMatchObject({ ok: false });
    expect(
      await createTicketAction({
        targetDepartmentId: firstDept.id,
        category: "Jaringan & Perangkat IT",
        priority: "high",
        title: "Koneksi scanner gudang terputus",
        description: "Mohon pengecekan titik akses Wi-Fi koridor utama gudang.",
      }),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });
    expect(
      await updateTicketAction({
        ticketId: firstTicket.id,
        status: "in_progress",
      }),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });
    expect(
      await addTicketCommentAction({
        ticketId: firstTicket.id,
        body: "Sedang ditindaklanjuti oleh tim teknis.",
      }),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    // 5. Employees actions (as admin)
    cookieJar.set(DEMO_ROLE_COOKIE, "admin");
    const invalidEmpForm = new FormData();
    invalidEmpForm.set("nik", "X");
    expect((await createEmployeeAction({}, invalidEmpForm)).error).toBeTruthy();

    const validEmpForm = new FormData();
    validEmpForm.set("nik", "KRY900");
    validEmpForm.set("fullName", "Karyawan Simulasi Demo");
    validEmpForm.set("departmentId", firstDept.id);
    validEmpForm.set("role", "employee");
    validEmpForm.set("currentJoinDate", "2026-12-01");
    validEmpForm.set("initialPassword", "SerakDemo2026");
    expect(await createEmployeeAction({}, validEmpForm)).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
      success: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    const updateEmpForm = new FormData();
    updateEmpForm.set("fullName", "Operator Gudang");
    updateEmpForm.set("departmentId", DEMO_ACCOUNTS.employee.departmentId);
    updateEmpForm.set("role", "employee");
    expect(
      await updateEmployeeAction(DEMO_ACCOUNTS.employee.id, {}, updateEmpForm),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    const resetPassForm = new FormData();
    resetPassForm.set("newTemporaryPassword", "ResetDemo2026");
    expect(
      await resetEmployeePasswordAction(
        DEMO_ACCOUNTS.employee.id,
        {},
        resetPassForm,
      ),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    const statusForm = new FormData();
    statusForm.set("targetStatus", "frozen");
    statusForm.set("exitReason", "Simulasi pembekuan akun sementara");
    statusForm.set("autoCancelPendingRequests", "on");
    expect(
      await changeEmployeeStatusAction(
        DEMO_ACCOUNTS.employee.id,
        {},
        statusForm,
      ),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    const inactiveEmp = DEMO_EMPLOYEES.find((e) => e.status !== "active")!;
    const rehireForm = new FormData();
    rehireForm.set("departmentId", inactiveEmp.departmentId);
    rehireForm.set("joinDate", "2026-12-29");
    expect(
      await reactivateOrRehireAction(inactiveEmp.id, {}, rehireForm),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    expect(
      await commitCsvImportAction(
        "departments",
        "code,name,erp_department_id\nQA,Quality Assurance,ERP-QA\n",
      ),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    // 6. Settings actions (as admin)
    const policyForm = new FormData();
    policyForm.set("maxLoanDays", "7");
    policyForm.set("fineEnabled", "on");
    policyForm.set("defaultDailyFine", "10000");
    policyForm.set("gracePeriodDays", "0");
    expect(await saveAssetPolicyAction({}, policyForm)).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    const catForm = new FormData();
    catForm.set("name", "Kategori Demo Baru");
    catForm.set("dailyFineOverride", "15000");
    catForm.set("maxLoanDaysOverride", "5");
    catForm.set("gracePeriodDaysOverride", "1");
    expect(await saveAssetCategoryOverrideAction({}, catForm)).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    expect(
      await resetAssetCategoryOverrideAction(
        availableAsset.categoryId,
        availableAsset.categoryName,
      ),
    ).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    const rulesForm = new FormData();
    for (const rt of ["permit", "overtime", "attendance_fix", "leave"]) {
      rulesForm.set(`warningHours_${rt}`, "2");
      rulesForm.set(`escalateHours_${rt}`, "4");
      rulesForm.set(`isActive_${rt}`, "on");
    }
    expect(await saveApprovalRulesAction({}, rulesForm)).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    const slaForm = new FormData();
    slaForm.set("urgent", "4");
    slaForm.set("high", "24");
    slaForm.set("medium", "48");
    slaForm.set("low", "120");
    expect(await saveTicketSlaAction({}, slaForm)).toMatchObject({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    // 7. Notifications actions
    expect(
      await markNotificationReadAction(DEMO_NOTIFICATIONS[0]!.id),
    ).toEqual({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });
    expect(await markAllNotificationsReadAction()).toEqual({
      ok: true,
      message: DEMO_SIMULATED_ACTION_MESSAGE,
    });

    expect(getDbSpy).not.toHaveBeenCalled();
  });
});
