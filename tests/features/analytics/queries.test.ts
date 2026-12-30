import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as dbModule from "@/db";
import {
  DEFAULT_ASSET_LOAN_POLICY,
  DEFAULT_HR_COMPENSATION_POLICY,
} from "@/shared/constants/defaults";
import { getDemoSession } from "@/shared/lib/demo";
import { ForbiddenError } from "@/shared/lib/errors";
import {
  buildDashboardAnalyticsBundle,
  getDashboardAnalytics,
  getTrailingCutoffPeriods,
  type RawAnalyticsDataset,
} from "@/features/analytics/queries";

function createControlledDataset(): RawAnalyticsDataset {
  return {
    departments: [
      { id: "dept-wh", code: "WH", name: "Warehouse & Logistics", isActive: true },
      { id: "dept-ops", code: "OPS", name: "Operations", isActive: true },
      { id: "dept-it", code: "IT", name: "Information Technology", isActive: true },
    ],
    hrRequests: [
      // Desember 2026 (WH): CUTI approved
      {
        id: "req-1",
        requestNo: "CUTI/2026/0101",
        type: "leave",
        status: "approved",
        requesterId: "emp-wh-1",
        requesterNik: "KRY001",
        requesterName: "Operator Gudang",
        requesterContractType: "pkwtt",
        departmentId: "dept-wh",
        departmentCode: "WH",
        departmentName: "Warehouse & Logistics",
        escalatedFromLead: false,
        rejectReason: null,
        payload: {
          kind: "leave",
          leaveSubtype: "tahunan",
          startDate: "2026-12-10",
          endDate: "2026-12-11",
          durationDays: 2,
          reason: "Cuti keluarga",
        },
        submittedAt: "2026-12-08T03:00:00.000Z",
        createdAt: "2026-12-08T03:00:00.000Z",
      },
      // Desember 2026 (WH): SPL approved 4 jam @ 35.000 = 140.000
      {
        id: "req-2",
        requestNo: "SPL/2026/0101",
        type: "overtime",
        status: "approved",
        requesterId: "emp-wh-1",
        requesterNik: "KRY001",
        requesterName: "Operator Gudang",
        requesterContractType: "pkwtt",
        departmentId: "dept-wh",
        departmentCode: "WH",
        departmentName: "Warehouse & Logistics",
        escalatedFromLead: false,
        rejectReason: null,
        payload: {
          kind: "overtime",
          mode: "aktual",
          date: "2026-12-15",
          startTime: "17:00",
          endTime: "21:00",
          durationHours: 4,
          workDescription: "Stok opname rak utama",
        },
        submittedAt: "2026-12-15T03:00:00.000Z",
        createdAt: "2026-12-15T03:00:00.000Z",
      },
      // Desember 2026 (WH): SPL rejected -> tidak boleh dihitung ke jam/biaya lembur
      {
        id: "req-3",
        requestNo: "SPL/2026/0102",
        type: "overtime",
        status: "rejected",
        requesterId: "emp-wh-1",
        requesterNik: "KRY001",
        requesterName: "Operator Gudang",
        requesterContractType: "pkwtt",
        departmentId: "dept-wh",
        departmentCode: "WH",
        departmentName: "Warehouse & Logistics",
        escalatedFromLead: false,
        rejectReason: "Tanpa instruksi SPL",
        payload: {
          kind: "overtime",
          mode: "aktual",
          date: "2026-12-16",
          startTime: "17:00",
          endTime: "19:00",
          durationHours: 2,
          workDescription: "Rapikan palet",
        },
        submittedAt: "2026-12-16T03:00:00.000Z",
        createdAt: "2026-12-16T03:00:00.000Z",
      },
      // Desember 2026 (WH): draft -> diabaikan dari tren & lembur
      {
        id: "req-draft",
        requestNo: "IZIN/2026/0199",
        type: "permit",
        status: "draft",
        requesterId: "emp-wh-1",
        requesterNik: "KRY001",
        requesterName: "Operator Gudang",
        requesterContractType: "pkwtt",
        departmentId: "dept-wh",
        departmentCode: "WH",
        departmentName: "Warehouse & Logistics",
        escalatedFromLead: false,
        rejectReason: null,
        payload: {
          kind: "permit",
          permitCategory: "urusan_pribadi",
          date: "2026-12-20",
          startTime: "08:00",
          endTime: "10:00",
          reason: "Draf belum dikirim",
        },
        submittedAt: null,
        createdAt: "2026-12-20T03:00:00.000Z",
      },
      // Desember 2026 (OPS): SPL pending_hr 3 jam Harian Lepas @ 20.000 = 60.000
      {
        id: "req-4",
        requestNo: "SPL/2026/0103",
        type: "overtime",
        status: "pending_hr",
        requesterId: "emp-ops-1",
        requesterNik: "HL002",
        requesterName: "Slamet Riyadi",
        requesterContractType: "harian_lepas",
        departmentId: "dept-ops",
        departmentCode: "OPS",
        departmentName: "Operations",
        escalatedFromLead: false,
        rejectReason: null,
        payload: {
          kind: "overtime",
          mode: "aktual",
          date: "2026-12-18",
          startTime: "17:00",
          endTime: "20:00",
          durationHours: 3,
          workDescription: "Distribusi malam",
        },
        submittedAt: "2026-12-18T03:00:00.000Z",
        createdAt: "2026-12-18T03:00:00.000Z",
      },
      // November 2026 (OPS): ABS approved
      {
        id: "req-5",
        requestNo: "ABS/2026/0101",
        type: "attendance_fix",
        status: "approved",
        requesterId: "emp-ops-1",
        requesterNik: "HL002",
        requesterName: "Slamet Riyadi",
        requesterContractType: "harian_lepas",
        departmentId: "dept-ops",
        departmentCode: "OPS",
        departmentName: "Operations",
        escalatedFromLead: true,
        rejectReason: null,
        payload: {
          kind: "attendance_fix",
          issueCategory: "kendala_mesin_absen",
          date: "2026-11-12",
          expectedClockIn: "08:00",
          expectedClockOut: "17:00",
          reason: "Mesin fingerprint padam",
        },
        submittedAt: "2026-11-12T03:00:00.000Z",
        createdAt: "2026-11-12T03:00:00.000Z",
      },
    ],
    assetCategories: [
      {
        id: "cat-it",
        name: "Perangkat IT",
        dailyFineOverride: 25000,
        maxLoanDaysOverride: 7,
        gracePeriodDaysOverride: 0,
      },
      {
        id: "cat-ga",
        name: "Inventaris GA",
        dailyFineOverride: null, // default 10.000
        maxLoanDaysOverride: 5,
        gracePeriodDaysOverride: 1,
      },
    ],
    assets: [
      {
        id: "ast-1",
        code: "AST-01",
        name: "Laptop Gudang",
        categoryId: "cat-it",
        categoryName: "Perangkat IT",
        status: "tersedia",
      },
      {
        id: "ast-2",
        code: "AST-02",
        name: "Scanner Zebra",
        categoryId: "cat-it",
        categoryName: "Perangkat IT",
        status: "dipinjam", // overdue oleh WH
      },
      {
        id: "ast-3",
        code: "AST-03",
        name: "HT Lapangan",
        categoryId: "cat-ga",
        categoryName: "Inventaris GA",
        status: "dipinjam", // aktif tepat waktu oleh OPS
      },
      {
        id: "ast-4",
        code: "AST-04",
        name: "Printer Rusak",
        categoryId: "cat-it",
        categoryName: "Perangkat IT",
        status: "rusak",
      },
    ],
    assetLoans: [
      // WH: Terlambat 4 hari (due 2026-12-26 vs ref 2026-12-30) @ Rp 25.000 = Rp 100.000 denda berjalan
      {
        id: "loan-1",
        loanNo: "PINJ/2026/001",
        assetId: "ast-2",
        assetCode: "AST-02",
        assetName: "Scanner Zebra",
        categoryId: "cat-it",
        categoryName: "Perangkat IT",
        employeeId: "emp-wh-1",
        borrowerNik: "KRY001",
        borrowerName: "Operator Gudang",
        departmentId: "dept-wh",
        departmentCode: "WH",
        departmentName: "Warehouse & Logistics",
        dateBorrow: "2026-12-20",
        dateDue: "2026-12-26",
        dateReturn: null,
        status: "terlambat",
        dailyFineSnapshot: null,
        lateDaysSnapshot: null,
        fineAmountSnapshot: null,
        notes: "Opname gudang",
      },
      // OPS: Dipinjam tepat waktu (due 2027-01-02)
      {
        id: "loan-2",
        loanNo: "PINJ/2026/002",
        assetId: "ast-3",
        assetCode: "AST-03",
        assetName: "HT Lapangan",
        categoryId: "cat-ga",
        categoryName: "Inventaris GA",
        employeeId: "emp-ops-1",
        borrowerNik: "HL002",
        borrowerName: "Slamet Riyadi",
        departmentId: "dept-ops",
        departmentCode: "OPS",
        departmentName: "Operations",
        dateBorrow: "2026-12-28",
        dateDue: "2027-01-02",
        dateReturn: null,
        status: "dipinjam",
        dailyFineSnapshot: null,
        lateDaysSnapshot: null,
        fineAmountSnapshot: null,
        notes: "Distribusi",
      },
      // OPS: Dikembalikan dengan denda final Rp 30.000 pada Desember 2026
      {
        id: "loan-3",
        loanNo: "PINJ/2026/003",
        assetId: "ast-1",
        assetCode: "AST-01",
        assetName: "Laptop Gudang",
        categoryId: "cat-it",
        categoryName: "Perangkat IT",
        employeeId: "emp-ops-1",
        borrowerNik: "HL002",
        borrowerName: "Slamet Riyadi",
        departmentId: "dept-ops",
        departmentCode: "OPS",
        departmentName: "Operations",
        dateBorrow: "2026-12-02",
        dateDue: "2026-12-05",
        dateReturn: "2026-12-08",
        status: "dikembalikan",
        dailyFineSnapshot: 10000,
        lateDaysSnapshot: 3,
        fineAmountSnapshot: 30000,
        notes: "Selesai",
      },
    ],
    tickets: [
      // Target WH: On-Time (resolved sebelum slaDueAt)
      {
        id: "tkt-1",
        ticketNo: "TKT/2026/001",
        reporterId: "emp-ops-1",
        reporterNik: "HL002",
        reporterName: "Slamet Riyadi",
        sourceDepartmentId: "dept-ops",
        sourceDepartmentCode: "OPS",
        sourceDepartmentName: "Operations",
        targetDepartmentId: "dept-wh",
        targetDepartmentCode: "WH",
        targetDepartmentName: "Warehouse & Logistics",
        assigneeNik: "SPV001",
        assigneeName: "Supervisor Gudang",
        category: "Stok",
        priority: "medium",
        status: "resolved",
        title: "Cek stok palet",
        erpRefNumber: "SO/001",
        slaDueAt: "2026-12-20T10:00:00.000Z",
        resolvedAt: "2026-12-19T15:00:00.000Z",
        closedAt: null,
        createdAt: "2026-12-18T08:00:00.000Z",
        updatedAt: "2026-12-19T15:00:00.000Z",
      },
      // Target WH: Breach (masih open melewati slaDueAt pada 2026-12-30)
      {
        id: "tkt-2",
        ticketNo: "TKT/2026/002",
        reporterId: "emp-ops-1",
        reporterNik: "HL002",
        reporterName: "Slamet Riyadi",
        sourceDepartmentId: "dept-ops",
        sourceDepartmentCode: "OPS",
        sourceDepartmentName: "Operations",
        targetDepartmentId: "dept-wh",
        targetDepartmentCode: "WH",
        targetDepartmentName: "Warehouse & Logistics",
        assigneeNik: "SPV001",
        assigneeName: "Supervisor Gudang",
        category: "Stok",
        priority: "urgent",
        status: "open",
        title: "Selisih pengiriman mendesak",
        erpRefNumber: null,
        slaDueAt: "2026-12-25T08:00:00.000Z",
        resolvedAt: null,
        closedAt: null,
        createdAt: "2026-12-24T08:00:00.000Z",
        updatedAt: "2026-12-24T08:00:00.000Z",
      },
      // Target IT: Breach (resolved terlambat setelah slaDueAt)
      {
        id: "tkt-3",
        ticketNo: "TKT/2026/003",
        reporterId: "emp-wh-1",
        reporterNik: "KRY001",
        reporterName: "Operator Gudang",
        sourceDepartmentId: "dept-wh",
        sourceDepartmentCode: "WH",
        sourceDepartmentName: "Warehouse & Logistics",
        targetDepartmentId: "dept-it",
        targetDepartmentCode: "IT",
        targetDepartmentName: "Information Technology",
        assigneeNik: "ADM001",
        assigneeName: "Admin IT",
        category: "Jaringan",
        priority: "high",
        status: "resolved",
        title: "Perbaikan switch",
        erpRefNumber: null,
        slaDueAt: "2026-12-10T10:00:00.000Z",
        resolvedAt: "2026-12-11T09:00:00.000Z",
        closedAt: null,
        createdAt: "2026-12-09T10:00:00.000Z",
        updatedAt: "2026-12-11T09:00:00.000Z",
      },
    ],
  };
}

describe("features/analytics/queries", () => {
  const originalDemoMode = process.env.DEMO_MODE;

  beforeEach(() => {
    delete process.env.DEMO_MODE;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalDemoMode === undefined) {
      delete process.env.DEMO_MODE;
    } else {
      process.env.DEMO_MODE = originalDemoMode;
    }
  });

  it("generates 6 chronological payroll cutoff periods safely including February clamping", () => {
    const periods = getTrailingCutoffPeriods({
      year: 2026,
      month: 5,
      cutoffDay: 30,
      count: 6,
    });

    expect(periods).toHaveLength(6);
    expect(periods.map((p) => `${p.year}-${p.month}`)).toEqual([
      "2025-12",
      "2026-1",
      "2026-2",
      "2026-3",
      "2026-4",
      "2026-5",
    ]);
    // Februari 2026 bukan tahun kabisat -> endDate ter-clamp ke 28 Feb, Maret mulai 1 Mar
    expect(periods[2]?.endDate).toBe("2026-02-28");
    expect(periods[3]?.startDate).toBe("2026-03-01");
  });

  it("aggregates all 4 global datasets accurately for hr_ga and admin", () => {
    const dataset = createControlledDataset();
    const referenceNow = new Date("2026-12-30T03:00:00.000Z"); // 10:00 WIB on 2026-12-30

    const bundle = buildDashboardAnalyticsBundle({
      actor: { role: "hr_ga", departmentId: "dept-it" },
      dataset,
      hrPolicy: DEFAULT_HR_COMPENSATION_POLICY,
      assetLoanPolicy: DEFAULT_ASSET_LOAN_POLICY,
      periodInput: { year: 2026, month: 12 },
      referenceNow,
    });

    // Scope Global Perusahaan + CSV enabled
    expect(bundle.scope).toEqual({
      kind: "company",
      badgeLabel: "Perusahaan",
      departmentId: null,
      departmentCode: null,
      departmentName: null,
      canExportCsv: true,
    });

    // 1. Tren Pengajuan HR (6 periode: Jul-Des 2026)
    expect(bundle.hrRequestTrend).toHaveLength(6);
    const novTrend = bundle.hrRequestTrend[4]!;
    const decTrend = bundle.hrRequestTrend[5]!;
    expect(novTrend.abs).toBe(1);
    expect(novTrend.total).toBe(1);
    // Des: 1 CUTI + 3 SPL (approved, rejected, pending_hr). Draft tidak ikut dihitung.
    expect(decTrend.cuti).toBe(1);
    expect(decTrend.spl).toBe(3);
    expect(decTrend.izin).toBe(0);
    expect(decTrend.total).toBe(4);

    // 2. Jam & Estimasi Biaya Lembur per Departemen (rejected SPL tidak dihitung)
    expect(bundle.overtimeSummary.totalRequests).toBe(2);
    expect(bundle.overtimeSummary.totalApprovedHours).toBe(4);
    expect(bundle.overtimeSummary.totalPendingHours).toBe(3);
    expect(bundle.overtimeSummary.totalHours).toBe(7);
    expect(bundle.overtimeSummary.totalApprovedCostIdr).toBe(140_000);
    expect(bundle.overtimeSummary.totalPendingCostIdr).toBe(60_000);
    expect(bundle.overtimeSummary.totalEstimatedCostIdr).toBe(200_000);

    // 3. Komposisi Status Aset & Denda
    expect(bundle.assetComposition).toMatchObject({
      tersedia: 1,
      dipinjam: 1,
      terlambat: 1,
      rusak: 1,
      totalAssets: 4,
      overdueLoansCount: 1,
      runningFineIdr: 100_000, // 4 hari * Rp 25.000 override kategori IT
      finalFineIdr: 30_000,
      combinedFineIdr: 130_000,
    });

    // 4. Performa SLA Tiket per Divisi Tujuan
    expect(bundle.ticketSlaSummary.totalTickets).toBe(3);
    expect(bundle.ticketSlaSummary.totalOnTime).toBe(1);
    expect(bundle.ticketSlaSummary.totalBreach).toBe(2);
    expect(bundle.ticketSlaSummary.overallOnTimeRatePercent).toBe(33);

    const whSla = bundle.ticketSlaSummary.byTargetDepartment.find(
      (d) => d.departmentCode === "WH",
    );
    const itSla = bundle.ticketSlaSummary.byTargetDepartment.find(
      (d) => d.departmentCode === "IT",
    );
    expect(whSla).toMatchObject({
      onTimeCount: 1,
      breachCount: 1,
      totalCount: 2,
      onTimeRatePercent: 50,
    });
    expect(itSla).toMatchObject({
      onTimeCount: 0,
      breachCount: 1,
      totalCount: 1,
      onTimeRatePercent: 0,
    });

    // Export counts terisi untuk HR/GA
    expect(bundle.exportRowCounts).toEqual({
      overtime: 3, // seluruh SPL non-draft
      hr_requests: 1, // 1 CUTI non-draft
      asset_loans: 3,
      ticket_sla: 3,
    });
  });

  it("strictly scopes all 4 datasets to lead's own department and disables CSV export", () => {
    const dataset = createControlledDataset();
    const referenceNow = new Date("2026-12-30T03:00:00.000Z");

    const leadBundle = buildDashboardAnalyticsBundle({
      actor: { role: "lead", departmentId: "dept-wh" },
      dataset,
      hrPolicy: DEFAULT_HR_COMPENSATION_POLICY,
      assetLoanPolicy: DEFAULT_ASSET_LOAN_POLICY,
      periodInput: { year: 2026, month: 12 },
      referenceNow,
    });

    expect(leadBundle.scope).toEqual({
      kind: "department",
      badgeLabel: "Departemen Warehouse & Logistics",
      departmentId: "dept-wh",
      departmentCode: "WH",
      departmentName: "Warehouse & Logistics",
      canExportCsv: false,
    });

    // Tren Nov milik OPS tidak boleh bocor ke Lead WH
    expect(leadBundle.hrRequestTrend[4]?.total).toBe(0);
    // Tren Des hanya dokumen WH (1 CUTI + 2 SPL non-draft = 3)
    expect(leadBundle.hrRequestTrend[5]?.total).toBe(3);

    // Lembur hanya menampilkan departemen WH (tanpa OPS/IT)
    expect(leadBundle.overtimeSummary.byDepartment).toHaveLength(1);
    expect(leadBundle.overtimeSummary.byDepartment[0]?.departmentCode).toBe(
      "WH",
    );
    expect(leadBundle.overtimeSummary.totalHours).toBe(4);
    expect(leadBundle.overtimeSummary.totalEstimatedCostIdr).toBe(140_000);

    // Denda final milik OPS (Rp 30.000) & pinjaman aktif OPS tidak bocor ke Lead WH
    expect(leadBundle.assetComposition.dipinjam).toBe(0);
    expect(leadBundle.assetComposition.terlambat).toBe(1);
    expect(leadBundle.assetComposition.runningFineIdr).toBe(100_000);
    expect(leadBundle.assetComposition.finalFineIdr).toBe(0);

    // Tiket SLA hanya menampilkan divisi tujuan WH
    expect(leadBundle.ticketSlaSummary.byTargetDepartment).toHaveLength(1);
    expect(
      leadBundle.ticketSlaSummary.byTargetDepartment[0]?.departmentCode,
    ).toBe("WH");
    expect(leadBundle.ticketSlaSummary.totalTickets).toBe(2);

    // Export counts dinolkan untuk Lead
    expect(leadBundle.exportRowCounts).toEqual({
      overtime: 0,
      hr_requests: 0,
      asset_loans: 0,
      ticket_sla: 0,
    });
  });

  it("blocks employee role from accessing analytics queries", async () => {
    process.env.DEMO_MODE = "true";
    const empSession = getDemoSession("employee");

    await expect(
      getDashboardAnalytics(empSession, { year: 2026, month: 12 }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("runs getDashboardAnalytics in DEMO_MODE=true with rich 6-month data and 0 DB calls", async () => {
    process.env.DEMO_MODE = "true";
    const getDbSpy = vi.spyOn(dbModule, "getDb");

    const adminBundle = await getDashboardAnalytics(getDemoSession("admin"), {
      year: 2026,
      month: 12,
      referenceNow: new Date("2026-12-30T03:00:00.000Z"),
    });

    expect(adminBundle.scope.badgeLabel).toBe("Perusahaan");
    expect(adminBundle.scope.canExportCsv).toBe(true);
    // Seluruh 6 periode pada fixture demo memiliki data hidup (> 0)
    expect(adminBundle.hrRequestTrend.every((pt) => pt.total > 0)).toBe(true);
    expect(adminBundle.overtimeSummary.byDepartment).toHaveLength(5);
    expect(adminBundle.overtimeSummary.totalHours).toBeGreaterThan(20);
    expect(adminBundle.assetComposition.totalAssets).toBeGreaterThanOrEqual(10);
    expect(adminBundle.assetComposition.runningFineIdr).toBeGreaterThan(0);
    expect(adminBundle.assetComposition.finalFineIdr).toBeGreaterThan(0);
    expect(adminBundle.ticketSlaSummary.totalTickets).toBeGreaterThanOrEqual(10);

    const leadBundle = await getDashboardAnalytics(getDemoSession("lead"), {
      year: 2026,
      month: 12,
      referenceNow: new Date("2026-12-30T03:00:00.000Z"),
    });
    expect(leadBundle.scope.badgeLabel).toBe(
      "Departemen Warehouse & Logistics",
    );
    expect(leadBundle.scope.canExportCsv).toBe(false);
    expect(leadBundle.overtimeSummary.byDepartment).toHaveLength(1);
    expect(leadBundle.ticketSlaSummary.byTargetDepartment).toHaveLength(1);

    expect(getDbSpy).not.toHaveBeenCalled();
  });
});
