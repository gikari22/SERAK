import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";

const cookieJar = new Map<string, string>();

const { getDbSpy } = vi.hoisted(() => ({
  getDbSpy: vi.fn(() => {
    throw new Error("DB connection must not be opened in DEMO_MODE=true");
  }),
}));

vi.mock("@/db", () => ({
  getDb: getDbSpy,
}));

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

import { reportAssetMaintenanceAction } from "@/features/assets/actions";
import { listAssetCatalog, listAssetCategories } from "@/features/assets/queries";
import {
  buildMaintenanceTicketDescription,
  orchestrateAssetMaintenanceTicket,
  resolveMaintenanceDepartmentId,
} from "@/features/assets/service";
import { getEmployeeOffboardingClearance } from "@/features/employees/queries";
import {
  assignSubscriptionSeatAction,
  createSubscriptionAction,
  revokeEmployeeSubscriptionSeatsAction,
  revokeSubscriptionSeatAction,
} from "@/features/subscriptions/actions";
import { getSubscriptionsWorkspace } from "@/features/subscriptions/queries";
import {
  assertSeatAssignmentAllowed,
  assertSubscriptionManager,
  getSubscriptionRenewalStatus,
  normalizeMonthlyCostIdr,
} from "@/features/subscriptions/service";
import { listTickets } from "@/features/tickets/queries";
import {
  DEMO_ACCOUNTS,
  DEMO_ASSETS,
  DEMO_DEPARTMENTS,
  DEMO_ROLE_COOKIE,
  DEMO_SOFTWARE_SUBSCRIPTIONS,
  DEMO_SUBSCRIPTION_SEATS,
  getDemoSession,
} from "@/shared/lib/demo";

describe("v1.5 Asset Maintenance Auto-Ticket & SaaS Subscriptions", () => {
  const originalDemoMode = process.env.DEMO_MODE;
  const originalPublicDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE;

  beforeEach(() => {
    cookieJar.clear();
    getDbSpy.mockClear();
    process.env.DEMO_MODE = "true";
    process.env.NEXT_PUBLIC_DEMO_MODE = "true";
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

  // =========================================================================
  // 1. Resolver divisi maintenance (override aset > default kategori > null)
  // =========================================================================
  describe("1. resolveMaintenanceDepartmentId", () => {
    const deptIt = DEMO_DEPARTMENTS[0]!.id;
    const deptHrga = DEMO_DEPARTMENTS[1]!.id;

    it("memprioritaskan override pada unit aset di atas default kategori", () => {
      expect(
        resolveMaintenanceDepartmentId(
          { maintenanceDepartmentId: deptIt },
          { maintenanceDepartmentId: deptHrga },
        ),
      ).toBe(deptIt);
    });

    it("fallback ke default kategori bila override pada unit aset bernilai null", () => {
      expect(
        resolveMaintenanceDepartmentId(
          { maintenanceDepartmentId: null },
          { maintenanceDepartmentId: deptHrga },
        ),
      ).toBe(deptHrga);
    });

    it("mengembalikan null bila aset dan kategori sama-sama tidak memiliki divisi maintenance", () => {
      expect(
        resolveMaintenanceDepartmentId(
          { maintenanceDepartmentId: null },
          { maintenanceDepartmentId: null },
        ),
      ).toBeNull();
      expect(resolveMaintenanceDepartmentId({}, null)).toBeNull();
    });
  });

  // =========================================================================
  // 2. Auto-create tiket maintenance + anti-duplicate guard
  // =========================================================================
  describe("2. Auto-create tiket maintenance & anti-duplicate guard", () => {
    const deptIt = DEMO_DEPARTMENTS[0]!;

    it("membuat tiket baru + mengirim notifikasi bila belum ada tiket aktif dan divisi maintenance terkonfigurasi", async () => {
      const createMaintenanceTicket = vi
        .fn()
        .mockResolvedValue({ id: "tkt-new-1", ticketNo: "TKT/2027/0010" });
      const notifyDepartment = vi.fn().mockResolvedValue(undefined);

      const outcome = await orchestrateAssetMaintenanceTicket(
        {
          asset: {
            id: "ast-1",
            code: "AST-IT-002",
            name: "Laptop ThinkPad L14",
            location: "Rak Pool IT Lt. 2",
            maintenanceDepartmentId: null,
          },
          category: { maintenanceDepartmentId: deptIt.id },
          issueDescription: "Baterai menggembung dan tidak mengisi daya.",
        },
        {
          findActiveTicketForAsset: async () => null,
          findActiveDepartment: async (id) =>
            id === deptIt.id ? { id: deptIt.id, name: deptIt.name } : null,
          resolveLastHolderLabel: async () => "Operator Gudang (KRY001)",
          createMaintenanceTicket,
          notifyDepartment,
        },
      );

      expect(outcome).toEqual({
        status: "created",
        ticketId: "tkt-new-1",
        ticketNo: "TKT/2027/0010",
        existingTicketNumber: null,
        reused: false,
        targetDepartmentId: deptIt.id,
        targetDepartmentName: deptIt.name,
      });
      expect(createMaintenanceTicket).toHaveBeenCalledTimes(1);
      const createdCall = createMaintenanceTicket.mock.calls[0]![0];
      expect(createdCall.targetDepartmentId).toBe(deptIt.id);
      expect(createdCall.title).toContain("AST-IT-002");
      expect(createdCall.description).toContain("AST-IT-002");
      expect(createdCall.description).toContain("Laptop ThinkPad L14");
      expect(createdCall.description).toContain("Rak Pool IT Lt. 2");
      expect(createdCall.description).toContain("Operator Gudang (KRY001)");
      expect(createdCall.description).toContain(
        "Baterai menggembung dan tidak mengisi daya.",
      );
      expect(notifyDepartment).toHaveBeenCalledWith({
        departmentId: deptIt.id,
        ticketNo: "TKT/2027/0010",
      });
    });

    it("tidak menduplikasi tiket aktif (anti-duplicate guard mengembalikan reused: true & existingTicketNumber)", async () => {
      const createMaintenanceTicket = vi.fn();
      const notifyDepartment = vi.fn();

      const outcome = await orchestrateAssetMaintenanceTicket(
        {
          asset: {
            id: "ast-1",
            code: "AST-WH-004",
            name: "Label Printer Thermal Gudang B",
            location: "Bengkel Maintenance GA",
            maintenanceDepartmentId: deptIt.id,
          },
          category: { maintenanceDepartmentId: deptIt.id },
          issueDescription: "Dilaporkan ulang oleh shift sore.",
        },
        {
          findActiveTicketForAsset: async () => ({
            id: "tkt-existing-1",
            ticketNo: "TKT/2026/0004",
            targetDepartmentId: deptIt.id,
            targetDepartmentName: deptIt.name,
          }),
          findActiveDepartment: async () => ({
            id: deptIt.id,
            name: deptIt.name,
          }),
          resolveLastHolderLabel: async () => null,
          createMaintenanceTicket,
          notifyDepartment,
        },
      );

      expect(outcome).toEqual({
        status: "reused",
        ticketId: "tkt-existing-1",
        ticketNo: "TKT/2026/0004",
        existingTicketNumber: "TKT/2026/0004",
        reused: true,
        targetDepartmentId: deptIt.id,
        targetDepartmentName: deptIt.name,
      });
      expect(createMaintenanceTicket).not.toHaveBeenCalled();
      expect(notifyDepartment).not.toHaveBeenCalled();
    });

    it("tidak melempar error jika divisi maintenance belum dikonfigurasi (status: unconfigured)", async () => {
      const createMaintenanceTicket = vi.fn();
      const outcome = await orchestrateAssetMaintenanceTicket(
        {
          asset: {
            id: "ast-unconf",
            code: "AST-XX-01",
            name: "Aset Tanpa Routing",
            location: null,
            maintenanceDepartmentId: null,
          },
          category: { maintenanceDepartmentId: null },
          issueDescription: "Tombol power tidak merespons.",
        },
        {
          findActiveTicketForAsset: async () => null,
          findActiveDepartment: async () => null,
          resolveLastHolderLabel: async () => null,
          createMaintenanceTicket,
          notifyDepartment: async () => {},
        },
      );

      expect(outcome.status).toBe("unconfigured");
      expect(outcome.ticketNo).toBeNull();
      expect(outcome.reused).toBe(false);
      expect(createMaintenanceTicket).not.toHaveBeenCalled();
    });

    it("buildMaintenanceTicketDescription memformat metadata lengkap aset", () => {
      const text = buildMaintenanceTicketDescription({
        assetCode: "INV-IT-001",
        assetName: "ThinkPad E14",
        location: "Meja WH-01",
        lastHolderLabel: "Operator Gudang (KRY001)",
        issueDescription: "Keyboard beberapa tombol macet.",
      });
      expect(text).toContain("Kode Aset: INV-IT-001");
      expect(text).toContain("Nama Aset: ThinkPad E14");
      expect(text).toContain("Lokasi: Meja WH-01");
      expect(text).toContain("PIC / Peminjam Terakhir: Operator Gudang (KRY001)");
      expect(text).toContain("Keyboard beberapa tombol macet.");
    });
  });

  // =========================================================================
  // 3. Validasi kapasitas seat SaaS & pencegahan duplicate active seat
  // =========================================================================
  describe("3. Validasi kapasitas seat SaaS & anti-duplikat seat aktif", () => {
    it("menolak assign seat bila kapasitas sudah penuh (activeSeats >= totalSeats)", () => {
      expect(() =>
        assertSeatAssignmentAllowed({
          subscriptionStatus: "active",
          totalSeats: 5,
          activeSeatsCount: 5,
          employeeAlreadyHasActiveSeat: false,
        }),
      ).toThrow(ValidationError);

      expect(() =>
        assertSeatAssignmentAllowed({
          subscriptionStatus: "active",
          totalSeats: 5,
          activeSeatsCount: 5,
          employeeAlreadyHasActiveSeat: false,
        }),
      ).toThrow(/Kapasitas seat penuh/i);
    });

    it("menolak assign seat bila karyawan sudah punya seat aktif di langganan yang sama", () => {
      expect(() =>
        assertSeatAssignmentAllowed({
          subscriptionStatus: "active",
          totalSeats: 15,
          activeSeatsCount: 5,
          employeeAlreadyHasActiveSeat: true,
        }),
      ).toThrow(/sudah memiliki seat aktif/i);
    });

    it("menolak assign seat pada langganan berstatus paused atau cancelled", () => {
      expect(() =>
        assertSeatAssignmentAllowed({
          subscriptionStatus: "paused",
          totalSeats: 10,
          activeSeatsCount: 2,
          employeeAlreadyHasActiveSeat: false,
        }),
      ).toThrow(/berstatus aktif/i);
    });

    it("mengizinkan assign seat saat langganan aktif, kapasitas tersedia, dan belum duplikat", () => {
      expect(() =>
        assertSeatAssignmentAllowed({
          subscriptionStatus: "active",
          totalSeats: 10,
          activeSeatsCount: 4,
          employeeAlreadyHasActiveSeat: false,
        }),
      ).not.toThrow();
    });
  });

  // =========================================================================
  // 4. RBAC & anti-IDOR SaaS
  // =========================================================================
  describe("4. RBAC & anti-IDOR modul SaaS", () => {
    it("employee hanya melihat seat SaaS aktif miliknya sendiri tanpa bocor biaya atau seat orang lain", async () => {
      const employeeActor = getDemoSession("employee");
      const bundle = await getSubscriptionsWorkspace(employeeActor);

      expect(bundle.accessMode).toBe("self");
      expect(bundle.subscriptions).toEqual([]);
      expect(bundle.departmentTeamSeats).toEqual([]);
      expect(bundle.summary).toBeNull();
      expect(bundle.mySeats.length).toBeGreaterThanOrEqual(2);

      // Pastikan setiap seat memang milik KRY001 dan tidak memuat field biaya
      const expectedOwnSeatIds = new Set(
        DEMO_SUBSCRIPTION_SEATS.filter(
          (s) => s.employeeId === employeeActor.id && s.status === "active",
        ).map((s) => s.id),
      );
      for (const seat of bundle.mySeats) {
        expect(expectedOwnSeatIds.has(seat.seatId)).toBe(true);
        expect("costPerCycle" in seat).toBe(false);
        expect("monthlyCostEstimate" in seat).toBe(false);
      }
    });

    it("lead bersifat read-only & hanya melihat langganan divisinya serta daftar seat aktif tim divisinya", async () => {
      const leadActor = getDemoSession("lead"); // WH department
      const bundle = await getSubscriptionsWorkspace(leadActor);

      expect(bundle.accessMode).toBe("department_readonly");
      expect(bundle.subscriptions.length).toBeGreaterThanOrEqual(1);
      expect(
        bundle.subscriptions.every(
          (s) => s.ownerDepartmentId === leadActor.departmentId,
        ),
      ).toBe(true);
      expect(bundle.departmentTeamSeats.length).toBeGreaterThanOrEqual(1);

      // Mutasi ditolak untuk lead & employee
      expect(() => assertSubscriptionManager(leadActor)).toThrow(ForbiddenError);
      expect(() => assertSubscriptionManager(getDemoSession("employee"))).toThrow(
        ForbiddenError,
      );
    });

    it("hr_ga dan admin memiliki akses penuh seluruh langganan & mutasi", async () => {
      for (const role of ["hr_ga", "admin"] as const) {
        const actor = getDemoSession(role);
        expect(() => assertSubscriptionManager(actor)).not.toThrow();

        const bundle = await getSubscriptionsWorkspace(actor);
        expect(bundle.accessMode).toBe("manage");
        expect(bundle.subscriptions.length).toBe(
          DEMO_SOFTWARE_SUBSCRIPTIONS.length,
        );
        expect(bundle.summary).not.toBeNull();
        expect(bundle.summary!.activeSubscriptionsCount).toBeGreaterThanOrEqual(
          4,
        );
      }
    });
  });

  // =========================================================================
  // 5. Kalkulasi reminder H-7 (WIB) & normalisasi biaya bulanan
  // =========================================================================
  describe("5. Reminder jatuh tempo H-7 & normalisasi biaya bulanan", () => {
    it("menghitung normalisasi biaya bulanan untuk monthly, quarterly, dan yearly", () => {
      expect(normalizeMonthlyCostIdr(2_775_000, "monthly")).toBe(2_775_000);
      expect(normalizeMonthlyCostIdr(4_500_000, "quarterly")).toBe(1_500_000);
      expect(normalizeMonthlyCostIdr(14_400_000, "yearly")).toBe(1_200_000);
    });

    it("menandai isDueSoon untuk 0 <= daysUntilRenewal <= 7 dan isOverdue untuk < 0 (anchor WIB)", () => {
      // 2027-01-10 23:30 UTC == 2027-01-11 06:30 WIB -> hari kalender WIB adalah 2027-01-11
      const wibAnchor = new Date("2027-01-10T23:30:00.000Z");

      // H-0 (hari ini WIB)
      const h0 = getSubscriptionRenewalStatus("2027-01-11", wibAnchor, "active");
      expect(h0.daysUntilRenewal).toBe(0);
      expect(h0.isDueSoon).toBe(true);
      expect(h0.isOverdue).toBe(false);
      expect(h0.badgeLabel).toContain("H-0");

      // H-4
      const h4 = getSubscriptionRenewalStatus("2027-01-15", wibAnchor, "active");
      expect(h4.daysUntilRenewal).toBe(4);
      expect(h4.isDueSoon).toBe(true);
      expect(h4.isOverdue).toBe(false);
      expect(h4.badgeLabel).toBe("H-4");

      // H-7 (batas inklusif)
      const h7 = getSubscriptionRenewalStatus("2027-01-18", wibAnchor, "active");
      expect(h7.daysUntilRenewal).toBe(7);
      expect(h7.isDueSoon).toBe(true);
      expect(h7.isOverdue).toBe(false);

      // H-8 (di luar H-7)
      const h8 = getSubscriptionRenewalStatus("2027-01-19", wibAnchor, "active");
      expect(h8.daysUntilRenewal).toBe(8);
      expect(h8.isDueSoon).toBe(false);
      expect(h8.isOverdue).toBe(false);
      expect(h8.badgeLabel).toBeNull();

      // Overdue (-2 hari)
      const overdue = getSubscriptionRenewalStatus(
        "2027-01-09",
        wibAnchor,
        "active",
      );
      expect(overdue.daysUntilRenewal).toBe(-2);
      expect(overdue.isOverdue).toBe(true);
      expect(overdue.isDueSoon).toBe(false);
      expect(overdue.badgeLabel).toBe("Lewat 2 hari");

      // Status paused/cancelled tidak memicu reminder
      const paused = getSubscriptionRenewalStatus(
        "2027-01-12",
        wibAnchor,
        "paused",
      );
      expect(paused.isDueSoon).toBe(false);
      expect(paused.isOverdue).toBe(false);
      expect(paused.urgency).toBe("inactive");
    });
  });

  // =========================================================================
  // 6. Integrasi Resign Clearance SaaS + revokeEmployeeSubscriptionSeatsAction
  // =========================================================================
  describe("6. Integrasi Resign Clearance SaaS & pencabutan seat massal", () => {
    it("getEmployeeOffboardingClearance menyertakan activeSubscriptionSeats karyawan", async () => {
      const clearance = await getEmployeeOffboardingClearance(
        DEMO_ACCOUNTS.employee.id,
      );

      expect(clearance.activeSubscriptionSeats.length).toBeGreaterThanOrEqual(2);
      expect(
        clearance.activeSubscriptionSeats.map((s) => s.subscriptionName),
      ).toEqual(
        expect.arrayContaining([
          "Google Workspace Business Standard",
          "Slack Pro",
        ]),
      );
      expect(clearance.totalClearanceItems).toBe(
        clearance.permanentAssets.length +
          clearance.activeLoans.length +
          clearance.activeSubscriptionSeats.length,
      );
    });

    it("revokeEmployeeSubscriptionSeatsAction menolak lead/employee dan mengizinkan hr_ga/admin", async () => {
      // Lead ditolak
      cookieJar.set(DEMO_ROLE_COOKIE, "lead");
      const leadRes = await revokeEmployeeSubscriptionSeatsAction(
        DEMO_ACCOUNTS.employee.id,
      );
      expect(leadRes.ok).toBe(false);

      // Employee ditolak
      cookieJar.set(DEMO_ROLE_COOKIE, "employee");
      const empRes = await revokeEmployeeSubscriptionSeatsAction(
        DEMO_ACCOUNTS.employee.id,
      );
      expect(empRes.ok).toBe(false);

      // HR/GA berhasil
      cookieJar.set(DEMO_ROLE_COOKIE, "hr_ga");
      const hrRes = await revokeEmployeeSubscriptionSeatsAction(
        DEMO_ACCOUNTS.employee.id,
      );
      expect(hrRes.ok).toBe(true);
      if (hrRes.ok) {
        expect(hrRes.revokedCount).toBeGreaterThanOrEqual(2);
      }
    });
  });

  // =========================================================================
  // 7. Kompatibilitas DEMO_MODE=true (0 DB calls)
  // =========================================================================
  describe("7. Kompatibilitas DEMO_MODE=true (0 DB calls)", () => {
    it("seluruh query & action v1.5 berjalan di Mode Demo tanpa membuka koneksi DB", async () => {
      // Query checks
      const categories = await listAssetCategories();
      const catalog = await listAssetCatalog();
      expect(categories.some((c) => Boolean(c.maintenanceDepartmentId))).toBe(
        true,
      );
      expect(catalog.some((a) => Boolean(a.maintenanceDepartmentId))).toBe(true);

      const adminActor = getDemoSession("admin");
      const tickets = await listTickets(adminActor);
      expect(tickets.some((t) => Boolean(t.linkedAsset))).toBe(true);

      const saasBundle = await getSubscriptionsWorkspace(adminActor);
      expect(
        saasBundle.subscriptions.some((s) => s.renewalStatus.isDueSoon),
      ).toBe(true);

      // Action checks (as admin)
      cookieJar.set(DEMO_ROLE_COOKIE, "admin");

      // Report maintenance pada AST-WH-004 -> reused existing TKT/2026/0004
      const astWh004 = DEMO_ASSETS.find((a) => a.code === "AST-WH-004")!;
      const reusedRes = await reportAssetMaintenanceAction({
        assetId: astWh004.id,
        issueDescription: "Printer masih bergaris putih saat cetak label.",
      });
      expect(reusedRes.ok).toBe(true);
      if (reusedRes.ok) {
        expect(reusedRes.maintenanceTicket?.reused).toBe(true);
        expect(reusedRes.maintenanceTicket?.existingTicketNumber).toBe(
          "TKT/2026/0004",
        );
      }

      // Report maintenance pada AST-IT-002 -> buat tiket simulasi baru ke IT
      const astIt002 = DEMO_ASSETS.find((a) => a.code === "AST-IT-002")!;
      const createdRes = await reportAssetMaintenanceAction({
        assetId: astIt002.id,
        issueDescription: "Layar laptop berkedip saat dihubungkan ke proyektor.",
      });
      expect(createdRes.ok).toBe(true);
      if (createdRes.ok) {
        expect(createdRes.maintenanceTicket?.status).toBe("created");
        expect(createdRes.maintenanceTicket?.ticketNo).toMatch(/^TKT\/\d{4}\//);
      }

      // SaaS create, assign duplicate guard, assign valid, revoke
      const createSubRes = await createSubscriptionAction({
        name: "Notion Enterprise",
        vendor: "Notion Labs",
        category: "Produktivitas & Email",
        billingCycle: "monthly",
        costPerCycle: 1_500_000,
        totalSeats: 10,
        renewalDate: "2027-02-01",
        ownerDepartmentId: DEMO_DEPARTMENTS[0]!.id,
      });
      expect(createSubRes.ok).toBe(true);

      // Duplicate seat guard di demo action
      const gwsSub = DEMO_SOFTWARE_SUBSCRIPTIONS[0]!;
      const dupSeatRes = await assignSubscriptionSeatAction({
        subscriptionId: gwsSub.id,
        employeeId: DEMO_ACCOUNTS.employee.id, // KRY001 sudah punya active seat GWS
      });
      expect(dupSeatRes.ok).toBe(false);

      // Revoke seat di demo action
      const revokeRes = await revokeSubscriptionSeatAction({
        seatId: DEMO_SUBSCRIPTION_SEATS[0]!.id,
      });
      expect(revokeRes.ok).toBe(true);

      expect(getDbSpy).not.toHaveBeenCalled();
    });
  });
});
