import fs from "node:fs";
import path from "node:path";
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
import { ForbiddenError } from "@/shared/lib/errors";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import {
  DEMO_ACCOUNTS,
  DEMO_ASSETS,
  DEMO_DEPARTMENTS,
  DEMO_HR_REQUESTS,
  DEMO_ROLE_COOKIE,
  getDemoSession,
  resetDemoEnabledModules,
} from "@/shared/lib/demo";
import {
  buildQuickActionItems,
  CORE_MODULE_KEYS,
  DEFAULT_ENABLED_MODULES,
  filterPortalNavItems,
  getDisabledModuleDefinition,
  isModuleEnabled,
  isStrictSystemOwner,
  MODULE_DISABLED_ERROR_MESSAGE,
  normalizeEnabledModules,
  resolveMobileBottomNav,
  TOGGLEABLE_MODULE_KEYS,
  TOGGLEABLE_MODULES,
  type EnabledModulesMap,
} from "@/features/feature-flags/helpers";
import { getEnabledModules } from "@/features/feature-flags/queries";
import {
  enforcePageModuleEnabled,
  requireModuleEnabled,
} from "@/features/feature-flags/guard";
import { updateEnabledModulesAction } from "@/features/feature-flags/actions";
import { borrowAssetAction } from "@/features/assets/actions";
import { createSubscriptionAction } from "@/features/subscriptions/actions";
import { createHrRequestAction } from "@/features/requests/actions";
import { approveHrRequestAction } from "@/features/approvals/actions";
import { createTicketAction } from "@/features/tickets/actions";
import { createAnnouncementAction } from "@/features/announcements/actions";
import {
  addRecordNoteAction,
  getRecordChatterAction,
} from "@/features/chatter/actions";
import { GET as analyticsExportGet } from "@/app/api/analytics/export/route";

function makeActor(
  overrides: Partial<ActiveEmployeeSession> & {
    role: ActiveEmployeeSession["role"];
  },
): ActiveEmployeeSession {
  return {
    id: "emp-test-1",
    authUserId: "auth-test-1",
    nik: "TST001",
    fullName: "Pengguna Uji",
    email: "test@serak.local",
    departmentId: "10000000-0000-4000-8000-000000000001",
    managerId: null,
    status: "active",
    mustChangePassword: false,
    isSystemOwner: false,
    ...overrides,
  };
}

describe("features/feature-flags & hybrid mobile navigation", () => {
  const originalDemoMode = process.env.DEMO_MODE;
  const originalPublicDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE;

  beforeEach(() => {
    cookieJar.clear();
    resetDemoEnabledModules();
    delete process.env.DEMO_MODE;
    delete process.env.NEXT_PUBLIC_DEMO_MODE;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cookieJar.clear();
    resetDemoEnabledModules();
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

  // ==========================================================================
  // 1. Normalisasi, Default enabledModules & Kekebalan Modul Inti + Client-Safe
  // ==========================================================================
  it("normalizes enabledModules with safe defaults (all 7 true) and keeps core modules immune to deactivation", () => {
    expect(TOGGLEABLE_MODULES).toHaveLength(7);
    expect(TOGGLEABLE_MODULE_KEYS).toEqual([
      "hr_requests",
      "approvals",
      "assets",
      "tickets",
      "announcements",
      "analytics",
      "chatter",
    ]);

    for (const key of TOGGLEABLE_MODULE_KEYS) {
      expect(DEFAULT_ENABLED_MODULES[key]).toBe(true);
    }

    // Fallback ke semua true untuk input kosong / korup
    expect(normalizeEnabledModules(undefined)).toEqual(DEFAULT_ENABLED_MODULES);
    expect(normalizeEnabledModules(null)).toEqual(DEFAULT_ENABLED_MODULES);
    expect(normalizeEnabledModules("invalid")).toEqual(DEFAULT_ENABLED_MODULES);
    expect(normalizeEnabledModules([1, 2, 3])).toEqual(DEFAULT_ENABLED_MODULES);

    // Partial toggle tetap menjaga modul lain default true
    const partial = normalizeEnabledModules({
      assets: false,
      chatter: false,
      tickets: "not-a-boolean",
    });
    expect(partial).toEqual({
      ...DEFAULT_ENABLED_MODULES,
      assets: false,
      chatter: false,
      tickets: true,
    });

    // Upaya mematikan modul inti diabaikan sepenuhnya
    const maliciousPayload = {
      dashboard: false,
      notifications: false,
      employees: false,
      settings: false,
      hr_requests: false,
    };
    const normalizedMalicious = normalizeEnabledModules(maliciousPayload);
    expect("dashboard" in normalizedMalicious).toBe(false);
    expect("settings" in normalizedMalicious).toBe(false);
    expect(normalizedMalicious.hr_requests).toBe(false);

    for (const coreKey of CORE_MODULE_KEYS) {
      expect(isModuleEnabled(maliciousPayload, coreKey)).toBe(true);
      expect(isModuleEnabled(null, coreKey)).toBe(true);
    }
    expect(isModuleEnabled(maliciousPayload, "hr_requests")).toBe(false);
    expect(isModuleEnabled(maliciousPayload, "assets")).toBe(true);
    expect(isModuleEnabled(maliciousPayload, "unknown_module")).toBe(false);

    // Lookup banner ?module_disabled=... aman dari string arbitrer
    expect(getDisabledModuleDefinition("assets")?.label).toBe(
      "Aset, Inventaris & Lisensi SaaS",
    );
    expect(getDisabledModuleDefinition("dashboard")).toBeNull();
    expect(getDisabledModuleDefinition("<script>alert(1)</script>")).toBeNull();

    // Verifikasi helpers.ts bebas dari import modul pg / drizzle / server
    const helpersSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/features/feature-flags/helpers.ts"),
      "utf8",
    );
    expect(helpersSource).not.toMatch(/from\s+["']pg["']/);
    expect(helpersSource).not.toMatch(/from\s+["']drizzle-orm/);
    expect(helpersSource).not.toMatch(/from\s+["']@\/db/);
    expect(helpersSource).not.toMatch(/next\/headers/);
  });

  // ==========================================================================
  // 2. Strict Owner Lock (isSystemOwner === true & role === "admin") + Audit Diff
  // ==========================================================================
  it("enforces Strict System Owner Lock on updateEnabledModulesAction and logs audit diff", async () => {
    const ownerActor = makeActor({
      id: "emp-owner",
      nik: "ADM001",
      role: "admin",
      isSystemOwner: true,
    });
    const regularAdmin = makeActor({
      id: "emp-admin-2",
      nik: "ADM002",
      role: "admin",
      isSystemOwner: false,
    });
    const hrActor = makeActor({
      id: "emp-hr",
      nik: "HRG001",
      role: "hr_ga",
      isSystemOwner: true, // tetap harus ditolak karena role bukan admin
    });
    const leadActor = makeActor({
      id: "emp-lead",
      nik: "SPV001",
      role: "lead",
      isSystemOwner: false,
    });
    const employeeActor = makeActor({
      id: "emp-kry",
      nik: "KRY001",
      role: "employee",
      isSystemOwner: false,
    });

    expect(isStrictSystemOwner(ownerActor)).toBe(true);
    expect(isStrictSystemOwner(regularAdmin)).toBe(false);
    expect(isStrictSystemOwner(hrActor)).toBe(false);
    expect(isStrictSystemOwner(leadActor)).toBe(false);
    expect(isStrictSystemOwner(employeeActor)).toBe(false);

    const saveNext = vi.fn().mockResolvedValue(undefined);
    const writeAudit = vi.fn().mockResolvedValue(undefined);
    const revalidate = vi.fn();

    // Non-owner roles wajib ditolak ForbiddenError tanpa menyentuh storage/audit
    for (const unauthorizedActor of [
      regularAdmin,
      hrActor,
      leadActor,
      employeeActor,
    ]) {
      await expect(
        updateEnabledModulesAction(
          { assets: false },
          {
            resolveActor: async () => unauthorizedActor,
            loadCurrent: async () => ({ ...DEFAULT_ENABLED_MODULES }),
            saveNext,
            writeAudit,
            revalidate,
          },
        ),
      ).rejects.toBeInstanceOf(ForbiddenError);
    }

    expect(saveNext).not.toHaveBeenCalled();
    expect(writeAudit).not.toHaveBeenCalled();

    // System Owner berhasil memperbarui modul & mencatat diff di audit log
    const res = await updateEnabledModulesAction(
      {
        assets: false,
        chatter: false,
        dashboard: false, // harus diabaikan
      },
      {
        resolveActor: async () => ownerActor,
        loadCurrent: async () => ({ ...DEFAULT_ENABLED_MODULES }),
        saveNext,
        writeAudit,
        revalidate,
      },
    );

    expect(res.ok).toBe(true);
    expect(res.enabledModules).toEqual({
      ...DEFAULT_ENABLED_MODULES,
      assets: false,
      chatter: false,
    });
    expect(res.changedModules).toEqual({
      assets: { from: true, to: false },
      chatter: { from: true, to: false },
    });

    expect(saveNext).toHaveBeenCalledWith(res.enabledModules, ownerActor.id);
    expect(writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorEmployeeId: ownerActor.id,
        actorRole: "admin",
        action: "SETTING_ENABLED_MODULES_UPDATE",
        entityType: "system_settings",
        entityId: "enabled_modules",
        beforeData: DEFAULT_ENABLED_MODULES,
        afterData: expect.objectContaining({
          assets: false,
          chatter: false,
          changedModules: {
            assets: { from: true, to: false },
            chatter: { from: true, to: false },
          },
        }),
      }),
    );
    expect(revalidate).toHaveBeenCalledTimes(1);
  });

  // ==========================================================================
  // 3. requireModuleEnabled & enforcePageModuleEnabled
  // ==========================================================================
  it("blocks disabled modules via requireModuleEnabled and redirects cleanly via enforcePageModuleEnabled", async () => {
    const simulatedState: EnabledModulesMap = {
      ...DEFAULT_ENABLED_MODULES,
      tickets: false,
      analytics: false,
    };

    // Modul aktif -> diizinkan
    await expect(
      requireModuleEnabled("assets", {
        loadEnabledModules: async () => simulatedState,
      }),
    ).resolves.toBeUndefined();

    // Modul inti -> selalu diizinkan
    await expect(
      requireModuleEnabled("settings", {
        loadEnabledModules: async () => simulatedState,
      }),
    ).resolves.toBeUndefined();

    // Modul nonaktif -> lempar ForbiddenError dengan pesan baku
    await expect(
      requireModuleEnabled("tickets", {
        loadEnabledModules: async () => simulatedState,
      }),
    ).rejects.toMatchObject({
      status: 403,
      message: MODULE_DISABLED_ERROR_MESSAGE,
    });

    await expect(
      requireModuleEnabled("analytics", {
        loadEnabledModules: async () => simulatedState,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Page-level guard: redirect ke /dashboard?module_disabled=<key>
    const redirectSpy = vi.fn((url: string): never => {
      throw new Error(`REDIRECT:${url}`);
    });

    await expect(
      enforcePageModuleEnabled("assets", {
        loadEnabledModules: async () => simulatedState,
        onRedirect: redirectSpy,
      }),
    ).resolves.toBeUndefined();
    expect(redirectSpy).not.toHaveBeenCalled();

    await expect(
      enforcePageModuleEnabled("tickets", {
        loadEnabledModules: async () => simulatedState,
        onRedirect: redirectSpy,
      }),
    ).rejects.toThrow("REDIRECT:/dashboard?module_disabled=tickets");
  });

  // ==========================================================================
  // 4. Filtering Quick-Action Grid & Navigasi (RBAC + enabledModules)
  // ==========================================================================
  it("filters Sidebar, Mobile Bottom Nav, and QuickActionGrid accurately by RBAC role and enabledModules", () => {
    // A. Semua modul aktif: cek pemisahan RBAC per role
    const empQuickAll = buildQuickActionItems({
      role: "employee",
      enabledModules: DEFAULT_ENABLED_MODULES,
      pendingApprovalCount: 5,
      unreadAnnouncementCount: 2,
    });
    expect(empQuickAll.map((i) => i.id)).toEqual([
      "hr_requests",
      "assets",
      "tickets",
      "announcements",
      "password",
    ]);
    expect(
      empQuickAll.find((i) => i.id === "announcements")?.badgeCount,
    ).toBe(2);

    const leadQuickAll = buildQuickActionItems({
      role: "lead",
      enabledModules: DEFAULT_ENABLED_MODULES,
      pendingApprovalCount: 4,
      unreadAnnouncementCount: 1,
    });
    expect(leadQuickAll.map((i) => i.id)).toContain("approvals");
    expect(leadQuickAll.map((i) => i.id)).not.toContain("employees");
    expect(leadQuickAll.map((i) => i.id)).not.toContain("settings");
    expect(leadQuickAll.find((i) => i.id === "approvals")?.badgeCount).toBe(4);

    const hrQuickAll = buildQuickActionItems({
      role: "hr_ga",
      enabledModules: DEFAULT_ENABLED_MODULES,
    });
    expect(hrQuickAll.map((i) => i.id)).toContain("employees");
    expect(hrQuickAll.map((i) => i.id)).not.toContain("settings");

    const adminQuickAll = buildQuickActionItems({
      role: "admin",
      enabledModules: DEFAULT_ENABLED_MODULES,
    });
    expect(adminQuickAll.map((i) => i.id)).toEqual([
      "hr_requests",
      "approvals",
      "assets",
      "tickets",
      "announcements",
      "employees",
      "settings",
      "password",
    ]);

    // B. Sebagian modul dimatikan: hilang dari Sidebar, Mobile Nav, dan QuickActionGrid
    const restrictedModules: EnabledModulesMap = {
      ...DEFAULT_ENABLED_MODULES,
      assets: false,
      tickets: false,
      approvals: false,
      announcements: false,
    };

    const adminSidebarRestricted = filterPortalNavItems(
      "admin",
      restrictedModules,
    );
    expect(adminSidebarRestricted.map((i) => i.href)).toEqual([
      "/dashboard",
      "/requests",
      "/hr/employees",
      "/admin/settings",
    ]);

    const empSidebarRestricted = filterPortalNavItems(
      "employee",
      restrictedModules,
    );
    expect(empSidebarRestricted.map((i) => i.href)).toEqual([
      "/dashboard",
      "/requests",
    ]);

    const adminQuickRestricted = buildQuickActionItems({
      role: "admin",
      enabledModules: restrictedModules,
    });
    expect(adminQuickRestricted.map((i) => i.id)).toEqual([
      "hr_requests",
      "employees",
      "settings",
      "password",
    ]);

    // C. Mobile Bottom Nav selalu <= 4 primary items (slot ke-5 tombol Lainnya -> maks 5 slot)
    for (const role of ["employee", "lead", "hr_ga", "admin"] as const) {
      const mobileAll = resolveMobileBottomNav(role, DEFAULT_ENABLED_MODULES);
      expect(mobileAll.primaryItems.length).toBeLessThanOrEqual(4);
      expect(mobileAll.primaryItems[0]?.href).toBe("/dashboard");

      const mobileRestricted = resolveMobileBottomNav(role, restrictedModules);
      expect(mobileRestricted.primaryItems.length).toBeLessThanOrEqual(4);
      expect(mobileRestricted.primaryItems[0]?.href).toBe("/dashboard");
      expect(
        mobileRestricted.allAllowedItems.some((i) => i.href === "/assets"),
      ).toBe(false);
    }
  });

  // ==========================================================================
  // 5. Kompatibilitas Penuh DEMO_MODE=true (0 DB Calls)
  // ==========================================================================
  it("supports in-memory Owner module toggles and guards all actions/APIs in DEMO_MODE=true with 0 DB calls", async () => {
    process.env.DEMO_MODE = "true";
    const getDbSpy = vi.spyOn(dbModule, "getDb");

    // Verifikasi hanya akun demo admin yang menjadi Owner Sistem
    expect(DEMO_ACCOUNTS.admin.isSystemOwner).toBe(true);
    expect(DEMO_ACCOUNTS.hr_ga.isSystemOwner).toBe(false);
    expect(DEMO_ACCOUNTS.lead.isSystemOwner).toBe(false);
    expect(DEMO_ACCOUNTS.employee.isSystemOwner).toBe(false);
    expect(getDemoSession("admin").isSystemOwner).toBe(true);
    expect(getDemoSession("hr_ga").isSystemOwner).toBe(false);

    // Non-owner demo roles ditolak saat mencoba mengubah modul global
    for (const nonOwnerRole of ["employee", "lead", "hr_ga"] as const) {
      cookieJar.set(DEMO_ROLE_COOKIE, nonOwnerRole);
      await expect(
        updateEnabledModulesAction({ assets: false }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    }

    // Owner demo (admin) mematikan semua 7 modul opsional secara in-memory
    cookieJar.set(DEMO_ROLE_COOKIE, "admin");
    const toggleResult = await updateEnabledModulesAction({
      hr_requests: false,
      approvals: false,
      assets: false,
      tickets: false,
      announcements: false,
      analytics: false,
      chatter: false,
    });

    expect(toggleResult.ok).toBe(true);
    const liveModules = await getEnabledModules();
    expect(liveModules).toEqual({
      hr_requests: false,
      approvals: false,
      assets: false,
      tickets: false,
      announcements: false,
      analytics: false,
      chatter: false,
    });

    // Verifikasi seluruh mutasi & API modul yang dimatikan langsung terblokir
    const availableAsset = DEMO_ASSETS.find((a) => a.status === "tersedia")!;
    const firstDept = DEMO_DEPARTMENTS[0]!;
    const waitingReq = DEMO_HR_REQUESTS.find(
      (r) => r.status === "waiting_lead",
    )!;

    const borrowRes = await borrowAssetAction({
      assetId: availableAsset.id,
      dateBorrow: "2027-01-02",
      dateDue: "2027-01-04",
    });
    expect(borrowRes).toEqual({
      ok: false,
      error: MODULE_DISABLED_ERROR_MESSAGE,
    });

    const saasRes = await createSubscriptionAction({
      name: "Figma Organization",
      vendor: "Figma",
      category: "Design",
      billingCycle: "monthly",
      costPerCycle: 250000,
      totalSeats: 10,
      renewalDate: "2027-02-01",
      ownerDepartmentId: firstDept.id,
      status: "active",
    });
    expect(saasRes).toEqual({
      ok: false,
      error: MODULE_DISABLED_ERROR_MESSAGE,
    });

    const reqRes = await createHrRequestAction({
      payload: {
        kind: "permit",
        permitCategory: "urusan_pribadi",
        date: "2027-01-03",
        startTime: "09:00",
        endTime: "11:00",
        reason: "Keperluan dokumen administrasi",
      },
      saveAsDraft: false,
    });
    expect(reqRes).toEqual({
      ok: false,
      error: MODULE_DISABLED_ERROR_MESSAGE,
    });

    const approvalRes = await approveHrRequestAction({
      requestId: waitingReq.id,
    });
    expect(approvalRes).toEqual({
      ok: false,
      error: MODULE_DISABLED_ERROR_MESSAGE,
    });

    const ticketRes = await createTicketAction({
      targetDepartmentId: firstDept.id,
      category: "Perangkat IT",
      priority: "medium",
      title: "Pengecekan akses jaringan",
      description: "Mohon pengecekan router area operasional lantai dua.",
    });
    expect(ticketRes).toEqual({
      ok: false,
      error: MODULE_DISABLED_ERROR_MESSAGE,
    });

    const announceRes = await createAnnouncementAction({
      category: "pengumuman",
      title: "Pengumuman Uji Blokir Modul",
      content: "Isi pengumuman minimal sepuluh karakter untuk pengujian.",
      documentUrl: null,
      targetDepartmentId: null,
      isPinned: false,
      requiresAcknowledgment: false,
      expiresAt: null,
    });
    expect(announceRes).toEqual({
      ok: false,
      error: MODULE_DISABLED_ERROR_MESSAGE,
    });

    const chatterReadRes = await getRecordChatterAction({
      entityType: "request",
      entityId: waitingReq.id,
    });
    expect(chatterReadRes).toEqual({
      ok: false,
      error: MODULE_DISABLED_ERROR_MESSAGE,
    });

    const chatterWriteRes = await addRecordNoteAction({
      entityType: "request",
      entityId: waitingReq.id,
      body: "Catatan uji saat chatter dimatikan",
      isInternal: false,
    });
    expect(chatterWriteRes).toEqual({
      ok: false,
      error: MODULE_DISABLED_ERROR_MESSAGE,
    });

    const exportReq = new Request(
      "http://localhost/api/analytics/export?dataset=requests&year=2027&month=1",
      {
        headers: { cookie: `${DEMO_ROLE_COOKIE}=admin` },
      },
    );
    const exportRes = await analyticsExportGet(exportReq);
    expect(exportRes.status).toBe(403);
    expect(await exportRes.json()).toEqual({
      error: MODULE_DISABLED_ERROR_MESSAGE,
    });

    // Mengaktifkan kembali modul memulihkan akses seketika dengan 0 DB calls
    await updateEnabledModulesAction({ ...DEFAULT_ENABLED_MODULES });
    const restoredBorrowRes = await borrowAssetAction({
      assetId: availableAsset.id,
      dateBorrow: "2027-01-02",
      dateDue: "2027-01-04",
    });
    expect(restoredBorrowRes.ok).toBe(true);

    expect(getDbSpy).not.toHaveBeenCalled();
  });
});
