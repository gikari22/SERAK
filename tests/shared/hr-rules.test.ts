import { describe, expect, it } from "vitest";
import { DEFAULT_HR_COMPENSATION_POLICY } from "@/shared/constants/defaults";
import {
  calculateAnnualLeaveEntitlement,
  calculateOvertimeCompensation,
  calculateTenureMonths,
  calculateThrEntitlement,
  explainAnnualLeaveStatus,
  getPayrollCutoffPeriod,
  normalizeHrCompensationPolicy,
} from "@/shared/lib/hr-rules";

describe("shared/hr-rules", () => {
  it("calculates completed tenure months accurately", () => {
    expect(calculateTenureMonths("2025-12-26", "2026-12-26")).toBe(12);
    expect(calculateTenureMonths("2025-12-27", "2026-12-26")).toBe(11);
    expect(calculateTenureMonths("2026-12-10", "2026-12-26")).toBe(0);
  });

  it("enforces Indonesian annual leave rules by tenure and contract type", () => {
    const pkwttSenior = calculateAnnualLeaveEntitlement(
      "pkwtt",
      "2024-03-01",
      "2026-12-26",
      DEFAULT_HR_COMPENSATION_POLICY,
    );
    expect(pkwttSenior.eligible).toBe(true);
    expect(pkwttSenior.quotaDays).toBe(12);

    const pkwtJunior = calculateAnnualLeaveEntitlement(
      "pkwt",
      "2026-04-01",
      "2026-12-26",
      DEFAULT_HR_COMPENSATION_POLICY,
    );
    expect(pkwtJunior.eligible).toBe(false);
    expect(pkwtJunior.quotaDays).toBe(0);

    const harianLepasSenior = calculateAnnualLeaveEntitlement(
      "harian_lepas",
      "2024-01-01",
      "2026-12-26",
      DEFAULT_HR_COMPENSATION_POLICY,
    );
    expect(harianLepasSenior.eligible).toBe(false);
    expect(harianLepasSenior.quotaDays).toBe(0);
  });

  it("calculates different overtime hourly rates per contract type", () => {
    const hl = calculateOvertimeCompensation(
      "harian_lepas",
      3,
      DEFAULT_HR_COMPENSATION_POLICY,
    );
    const pkwt = calculateOvertimeCompensation(
      "pkwt",
      3,
      DEFAULT_HR_COMPENSATION_POLICY,
    );
    const pkwtt = calculateOvertimeCompensation(
      "pkwtt",
      3,
      DEFAULT_HR_COMPENSATION_POLICY,
    );

    expect(hl.totalPay).toBe(60000);
    expect(pkwt.totalPay).toBe(84000);
    expect(pkwtt.totalPay).toBe(105000);
  });

  it("calculates THR (not eligible, prorated, and full) per Permenaker 6/2016", () => {
    const underOneMonth = calculateThrEntitlement(
      "pkwt",
      "2026-12-15",
      "2026-12-26",
      DEFAULT_HR_COMPENSATION_POLICY,
    );
    expect(underOneMonth.eligible).toBe(false);
    expect(underOneMonth.status).toBe("not_eligible");
    expect(underOneMonth.thrAmount).toBe(0);

    const sixMonths = calculateThrEntitlement(
      "pkwt",
      "2026-06-01",
      "2026-12-26",
      DEFAULT_HR_COMPENSATION_POLICY,
    );
    expect(sixMonths.eligible).toBe(true);
    expect(sixMonths.status).toBe("prorated");
    expect(sixMonths.thrAmount).toBe(2500000);

    const overTwelveMonthsHl = calculateThrEntitlement(
      "harian_lepas",
      "2025-07-01",
      "2026-12-26",
      DEFAULT_HR_COMPENSATION_POLICY,
    );
    expect(overTwelveMonthsHl.eligible).toBe(true);
    expect(overTwelveMonthsHl.status).toBe("full");
    expect(overTwelveMonthsHl.thrAmount).toBe(3500000);
  });

  it("normalizes HR policy with safe payrollCutoffDay fallback (30)", () => {
    expect(DEFAULT_HR_COMPENSATION_POLICY.payrollCutoffDay).toBe(30);
    const normalized = normalizeHrCompensationPolicy({
      annualLeaveQuotaDays: 12,
    });
    expect(normalized.payrollCutoffDay).toBe(30);
    expect(normalized.byContractType.pkwtt.overtimeHourlyRate).toBe(35000);
  });

  it("calculates payroll cutoff periods accurately for cutoffDay 20, 25, 30, 31 across leap/non-leap Feb and year boundary", () => {
    // cutoffDay = 20
    expect(
      getPayrollCutoffPeriod({ year: 2026, month: 12, cutoffDay: 20 }),
    ).toMatchObject({
      startDate: "2026-11-21",
      endDate: "2026-12-20",
      label: "Desember 2026",
    });

    // cutoffDay = 25 (contoh prompt + lintas tahun Januari <-> Desember)
    expect(
      getPayrollCutoffPeriod({ year: 2026, month: 12, cutoffDay: 25 }),
    ).toMatchObject({
      startDate: "2026-11-26",
      endDate: "2026-12-25",
      label: "Desember 2026",
    });
    expect(
      getPayrollCutoffPeriod({ year: 2026, month: 1, cutoffDay: 25 }),
    ).toMatchObject({
      startDate: "2025-12-26",
      endDate: "2026-01-25",
      label: "Januari 2026",
    });

    // cutoffDay = 30 di Februari non-kabisat (2026-02) & Maret lanjutannya tanpa overlap/invalid date
    expect(
      getPayrollCutoffPeriod({ year: 2026, month: 2, cutoffDay: 30 }),
    ).toMatchObject({
      startDate: "2026-01-31",
      endDate: "2026-02-28",
      label: "Februari 2026",
    });
    expect(
      getPayrollCutoffPeriod({ year: 2026, month: 3, cutoffDay: 30 }),
    ).toMatchObject({
      startDate: "2026-03-01",
      endDate: "2026-03-30",
      label: "Maret 2026",
    });

    // cutoffDay = 30 di Februari kabisat (2024-02)
    expect(
      getPayrollCutoffPeriod({ year: 2024, month: 2, cutoffDay: 30 }),
    ).toMatchObject({
      startDate: "2024-01-31",
      endDate: "2024-02-29",
      label: "Februari 2024",
    });

    // cutoffDay = 31 (clamping penuh ke akhir setiap bulan + lintas tahun)
    expect(
      getPayrollCutoffPeriod({ year: 2026, month: 1, cutoffDay: 31 }),
    ).toMatchObject({
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      label: "Januari 2026",
    });
    expect(
      getPayrollCutoffPeriod({ year: 2026, month: 2, cutoffDay: 31 }),
    ).toMatchObject({
      startDate: "2026-02-01",
      endDate: "2026-02-28",
      label: "Februari 2026",
    });
    expect(
      getPayrollCutoffPeriod({ year: 2024, month: 2, cutoffDay: 31 }),
    ).toMatchObject({
      startDate: "2024-02-01",
      endDate: "2024-02-29",
      label: "Februari 2024",
    });
  });

  it("explains annual leave status for harian_lepas, pkwt < 12 months, and pkwtt >= 12 months", () => {
    const hl = explainAnnualLeaveStatus({
      contractType: "harian_lepas",
      joinDateIso: "2024-01-01",
      referenceDateIso: "2026-12-30",
      entitledDays: 0,
      usedDays: 0,
    });
    expect(hl.eligible).toBe(false);
    expect(hl.eligibleFromIso).toBeNull();
    expect(hl.resetDateIso).toBeNull();
    expect(hl.reasonTitle.toLowerCase()).toContain("harian lepas");

    const pkwtJunior = explainAnnualLeaveStatus({
      contractType: "pkwt",
      joinDateIso: "2026-04-01",
      referenceDateIso: "2026-12-30",
      entitledDays: 0,
      usedDays: 0,
    });
    expect(pkwtJunior.eligible).toBe(false);
    expect(pkwtJunior.eligibleFromIso).toBe("2027-04-01");
    expect(pkwtJunior.resetDateIso).toBeNull();
    expect(pkwtJunior.reasonTitle).toContain("8 bulan");
    expect(pkwtJunior.reasonDetail).toContain("1 April 2027");

    const pkwttSenior = explainAnnualLeaveStatus({
      contractType: "pkwtt",
      joinDateIso: "2024-06-01",
      referenceDateIso: "2026-12-30",
      entitledDays: 12,
      usedDays: 2,
    });
    expect(pkwttSenior.eligible).toBe(true);
    expect(pkwttSenior.eligibleFromIso).toBe("2025-06-01");
    expect(pkwttSenior.resetDateIso).toBe("2027-01-01");
    expect(pkwttSenior.reasonTitle).toContain("10 dari 12 hari");
    expect(pkwttSenior.reasonDetail).toContain("31 Desember 2026");
    expect(pkwttSenior.reasonDetail).toContain("1 Januari 2027");
  });
});