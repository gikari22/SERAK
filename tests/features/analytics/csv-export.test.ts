import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as dbModule from "@/db";
import {
  DEFAULT_ASSET_LOAN_POLICY,
  DEFAULT_HR_COMPENSATION_POLICY,
} from "@/shared/constants/defaults";
import { parseCsvRecords } from "@/shared/lib/csv";
import { DEMO_ROLE_COOKIE, getDemoSession } from "@/shared/lib/demo";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import { GET as exportAnalyticsRoute } from "@/app/api/analytics/export/route";
import {
  ASSET_LOANS_CSV_HEADERS,
  buildAnalyticsCsvExport,
  exportAnalyticsCsv,
  HR_REQUESTS_CSV_HEADERS,
  OVERTIME_CSV_HEADERS,
  TICKET_SLA_CSV_HEADERS,
} from "@/features/analytics/csv-export";
import type { RawAnalyticsDataset } from "@/features/analytics/queries";

function createMaliciousFixtureDataset(): RawAnalyticsDataset {
  return {
    departments: [
      { id: "dept-wh", code: "WH", name: "Warehouse, Logistics", isActive: true },
    ],
    hrRequests: [
      {
        id: "req-spl-1",
        requestNo: "SPL/2026/0901",
        type: "overtime",
        status: "approved",
        requesterId: "emp-1",
        requesterNik: "KRY001",
        requesterName: 'Budi "Shift A", Jr.',
        requesterContractType: "pkwtt",
        departmentId: "dept-wh",
        departmentCode: "WH",
        departmentName: "Warehouse, Logistics",
        escalatedFromLead: false,
        rejectReason: null,
        payload: {
          kind: "overtime",
          mode: "aktual",
          date: "2026-12-18",
          startTime: "17:00",
          endTime: "20:00",
          durationHours: 3,
          workDescription: "=CMD|' /C calc'!A0, rak \"B\"",
        },
        submittedAt: "2026-12-18T03:00:00.000Z",
        createdAt: "2026-12-18T03:00:00.000Z",
      },
      {
        id: "req-izin-1",
        requestNo: "IZIN/2026/0901",
        type: "permit",
        status: "rejected",
        requesterId: "emp-1",
        requesterNik: "KRY001",
        requesterName: "+AdminSpoof",
        requesterContractType: "pkwtt",
        departmentId: "dept-wh",
        departmentCode: "WH",
        departmentName: "Warehouse, Logistics",
        escalatedFromLead: true,
        rejectReason: "-Ditolak karena kuota shift penuh",
        payload: {
          kind: "permit",
          permitCategory: "urusan_pribadi",
          date: "2026-12-20",
          startTime: "08:00",
          endTime: "10:00",
          reason: "@SUM(1,2) keperluan mendadak",
        },
        submittedAt: "2026-12-20T03:00:00.000Z",
        createdAt: "2026-12-20T03:00:00.000Z",
      },
    ],
    assetCategories: [
      {
        id: "cat-1",
        name: "Perangkat IT",
        dailyFineOverride: 25000,
        maxLoanDaysOverride: 7,
        gracePeriodDaysOverride: 0,
      },
    ],
    assets: [],
    assetLoans: [
      {
        id: "loan-1",
        loanNo: "PINJ/2026/0901",
        assetId: "ast-1",
        assetCode: "AST-IT-01",
        assetName: 'Scanner "Zebra", Unit 2',
        categoryId: "cat-1",
        categoryName: "Perangkat IT",
        employeeId: "emp-1",
        borrowerNik: "KRY001",
        borrowerName: "Operator Gudang",
        departmentId: "dept-wh",
        departmentCode: "WH",
        departmentName: "Warehouse, Logistics",
        dateBorrow: "2026-12-15",
        dateDue: "2026-12-20",
        dateReturn: null,
        status: "terlambat",
        dailyFineSnapshot: null,
        lateDaysSnapshot: null,
        fineAmountSnapshot: null,
        notes: '+IMPORTXML("http://evil.example","//a")',
      },
    ],
    tickets: [
      {
        id: "tkt-1",
        ticketNo: "TKT/2026/0901",
        reporterId: "emp-1",
        reporterNik: "KRY001",
        reporterName: "Operator Gudang",
        sourceDepartmentId: "dept-wh",
        sourceDepartmentCode: "WH",
        sourceDepartmentName: "Warehouse, Logistics",
        targetDepartmentId: "dept-wh",
        targetDepartmentCode: "WH",
        targetDepartmentName: "Warehouse, Logistics",
        assigneeNik: "SPV001",
        assigneeName: "Supervisor Gudang",
        category: "Stok",
        priority: "urgent",
        status: "open",
        title: '=HYPERLINK("http://malicious.local","Klik")',
        erpRefNumber: "-ERP/99",
        slaDueAt: "2026-12-22T08:00:00.000Z",
        resolvedAt: null,
        closedAt: null,
        createdAt: "2026-12-21T08:00:00.000Z",
        updatedAt: "2026-12-21T08:00:00.000Z",
      },
    ],
  };
}

describe("features/analytics/csv-export & /api/analytics/export", () => {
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

  it("serializes all 4 datasets with exact headers, RFC-4180 comma/quote escaping, and anti-CSV-formula-injection", () => {
    const rawData = createMaliciousFixtureDataset();
    const referenceNow = new Date("2026-12-30T03:00:00.000Z");

    // 1. Overtime CSV (= prefix, embedded comma & double quotes)
    const overtimeCsv = buildAnalyticsCsvExport({
      dataset: "overtime",
      rawData,
      hrPolicy: DEFAULT_HR_COMPENSATION_POLICY,
      assetLoanPolicy: DEFAULT_ASSET_LOAN_POLICY,
      year: 2026,
      month: 12,
      referenceNow,
    });
    expect(overtimeCsv.fileName).toBe("serak-overtime-2026-12.csv");
    expect(overtimeCsv.rowCount).toBe(1);
    const parsedOvertime = parseCsvRecords(overtimeCsv.csvContent);
    expect(parsedOvertime.headers).toEqual([...OVERTIME_CSV_HEADERS]);
    expect(parsedOvertime.rows[0]?.values.employee_name).toBe(
      'Budi "Shift A", Jr.',
    );
    expect(parsedOvertime.rows[0]?.values.department_name).toBe(
      "Warehouse, Logistics",
    );
    expect(parsedOvertime.rows[0]?.values.work_description).toBe(
      `'=CMD|' /C calc'!A0, rak "B"`,
    );
    expect(parsedOvertime.rows[0]?.values.estimated_pay_idr).toBe("105000");

    // 2. HR Requests CSV (+, @, - prefixes)
    const hrCsv = buildAnalyticsCsvExport({
      dataset: "hr_requests",
      rawData,
      hrPolicy: DEFAULT_HR_COMPENSATION_POLICY,
      assetLoanPolicy: DEFAULT_ASSET_LOAN_POLICY,
      year: 2026,
      month: 12,
      referenceNow,
    });
    expect(hrCsv.fileName).toBe("serak-hr-requests-2026-12.csv");
    const parsedHr = parseCsvRecords(hrCsv.csvContent);
    expect(parsedHr.headers).toEqual([...HR_REQUESTS_CSV_HEADERS]);
    expect(parsedHr.rows[0]?.values.employee_name).toBe("'+AdminSpoof");
    expect(parsedHr.rows[0]?.values.reason).toBe("'@SUM(1,2) keperluan mendadak");
    expect(parsedHr.rows[0]?.values.reject_reason).toBe(
      "'-Ditolak karena kuota shift penuh",
    );

    // 3. Asset Loans CSV (+ prefix & running fine calculation)
    const loanCsv = buildAnalyticsCsvExport({
      dataset: "asset_loans",
      rawData,
      hrPolicy: DEFAULT_HR_COMPENSATION_POLICY,
      assetLoanPolicy: DEFAULT_ASSET_LOAN_POLICY,
      year: 2026,
      month: 12,
      referenceNow,
    });
    expect(loanCsv.fileName).toBe("serak-asset-loans-2026-12.csv");
    const parsedLoans = parseCsvRecords(loanCsv.csvContent);
    expect(parsedLoans.headers).toEqual([...ASSET_LOANS_CSV_HEADERS]);
    expect(parsedLoans.rows[0]?.values.asset_name).toBe(
      'Scanner "Zebra", Unit 2',
    );
    expect(parsedLoans.rows[0]?.values.notes).toBe(
      `'+IMPORTXML("http://evil.example","//a")`,
    );
    expect(parsedLoans.rows[0]?.values.running_fine_idr).toBe("250000"); // 10 hari * 25.000

    // 4. Ticket SLA CSV (= and - prefixes & Breach detection)
    const ticketCsv = buildAnalyticsCsvExport({
      dataset: "ticket_sla",
      rawData,
      hrPolicy: DEFAULT_HR_COMPENSATION_POLICY,
      assetLoanPolicy: DEFAULT_ASSET_LOAN_POLICY,
      year: 2026,
      month: 12,
      referenceNow,
    });
    expect(ticketCsv.fileName).toBe("serak-ticket-sla-2026-12.csv");
    const parsedTickets = parseCsvRecords(ticketCsv.csvContent);
    expect(parsedTickets.headers).toEqual([...TICKET_SLA_CSV_HEADERS]);
    expect(parsedTickets.rows[0]?.values.sla_result).toBe("Breach");
    expect(parsedTickets.rows[0]?.values.title).toBe(
      `'=HYPERLINK("http://malicious.local","Klik")`,
    );
    expect(parsedTickets.rows[0]?.values.erp_ref_number).toBe("'-ERP/99");
  });

  it("enforces strict RBAC on exportAnalyticsCsv and GET /api/analytics/export", async () => {
    process.env.DEMO_MODE = "true";
    const getDbSpy = vi.spyOn(dbModule, "getDb");

    // Direct service calls: employee & lead ditolak
    await expect(
      exportAnalyticsCsv(getDemoSession("employee"), {
        dataset: "overtime",
        year: 2026,
        month: 12,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      exportAnalyticsCsv(getDemoSession("lead"), {
        dataset: "overtime",
        year: 2026,
        month: 12,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Invalid dataset -> ValidationError
    await expect(
      exportAnalyticsCsv(getDemoSession("hr_ga"), {
        dataset: "unknown_dataset",
        year: 2026,
        month: 12,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // HTTP Route Handler: 401 tanpa sesi
    const unauthRes = await exportAnalyticsRoute(
      new Request(
        "http://localhost/api/analytics/export?dataset=overtime&year=2026&month=12",
      ),
    );
    expect(unauthRes.status).toBe(401);

    // HTTP Route Handler: 403 untuk lead & employee
    for (const forbiddenRole of ["employee", "lead"] as const) {
      const res = await exportAnalyticsRoute(
        new Request(
          "http://localhost/api/analytics/export?dataset=overtime&year=2026&month=12",
          {
            headers: { cookie: `${DEMO_ROLE_COOKIE}=${forbiddenRole}` },
          },
        ),
      );
      expect(res.status).toBe(403);
    }

    // HTTP Route Handler: 400 untuk dataset/bulan tidak valid
    const badDatasetRes = await exportAnalyticsRoute(
      new Request(
        "http://localhost/api/analytics/export?dataset=invalid&year=2026&month=12",
        {
          headers: { cookie: `${DEMO_ROLE_COOKIE}=hr_ga` },
        },
      ),
    );
    expect(badDatasetRes.status).toBe(400);

    // HTTP Route Handler: 200 CSV untuk hr_ga & admin di seluruh 4 dataset
    for (const role of ["hr_ga", "admin"] as const) {
      for (const dataset of [
        "overtime",
        "hr_requests",
        "asset_loans",
        "ticket_sla",
      ] as const) {
        const res = await exportAnalyticsRoute(
          new Request(
            `http://localhost/api/analytics/export?dataset=${dataset}&year=2026&month=12`,
            {
              headers: { cookie: `${DEMO_ROLE_COOKIE}=${role}` },
            },
          ),
        );
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toContain("text/csv");
        expect(res.headers.get("Content-Disposition")).toContain(".csv");
        const body = await res.text();
        expect(body.split("\r\n").length).toBeGreaterThan(2);
      }
    }

    expect(getDbSpy).not.toHaveBeenCalled();
  });
});
