import { describe, expect, it } from "vitest";
import { DEFAULT_HR_COMPENSATION_POLICY } from "@/shared/constants/defaults";
import {
  calculateAnnualLeaveEntitlement,
  calculateOvertimeCompensation,
  calculateTenureMonths,
  calculateThrEntitlement,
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
});