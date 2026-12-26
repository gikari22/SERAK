import type {
  EmploymentContractType,
  HrCompensationPolicySetting,
} from "@/shared/constants/defaults";

function parseIsoDateUtc(isoDate: string): { year: number; month: number; day: number } {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) {
    throw new Error(`Format tanggal tidak valid: ${isoDate}`);
  }
  return { year: y, month: m, day: d };
}

/**
 * Menghitung lama bekerja dalam bulan penuh (completed months)
 * dari joinDateIso sampai referenceDateIso.
 */
export function calculateTenureMonths(
  joinDateIso: string,
  referenceDateIso: string,
): number {
  const start = parseIsoDateUtc(joinDateIso);
  const end = parseIsoDateUtc(referenceDateIso);

  let months = (end.year - start.year) * 12 + (end.month - start.month);
  if (end.day < start.day) {
    months -= 1;
  }

  return Math.max(0, months);
}

/**
 * Hak cuti tahunan sesuai UU Ketenagakerjaan:
 * - PKWT & PKWTT berhak cuti tahunan setelah bekerja minimal 12 bulan penuh.
 * - Harian Lepas tidak mendapat cuti tahunan berbayar (default).
 */
export function calculateAnnualLeaveEntitlement(
  contractType: EmploymentContractType,
  joinDateIso: string,
  referenceDateIso: string,
  policy: HrCompensationPolicySetting,
) {
  const tenureMonths = calculateTenureMonths(joinDateIso, referenceDateIso);
  const contractRule = policy.byContractType[contractType];

  if (!contractRule.eligibleForAnnualLeave) {
    return {
      eligible: false,
      tenureMonths,
      quotaDays: 0,
      reason: "Karyawan harian lepas tidak berhak atas cuti tahunan.",
    };
  }

  if (tenureMonths < policy.annualLeaveMinTenureMonths) {
    return {
      eligible: false,
      tenureMonths,
      quotaDays: 0,
      reason: `Masa kerja ${tenureMonths} bulan (minimal ${policy.annualLeaveMinTenureMonths} bulan untuk cuti tahunan).`,
    };
  }

  return {
    eligible: true,
    tenureMonths,
    quotaDays: policy.annualLeaveQuotaDays,
    reason: `Memenuhi syarat masa kerja ${tenureMonths} bulan.`,
  };
}

/**
 * Nominal lembur berdasarkan tarif per jam default per jenis kontrak.
 */
export function calculateOvertimeCompensation(
  contractType: EmploymentContractType,
  hours: number,
  policy: HrCompensationPolicySetting,
) {
  const safeHours = Math.max(0, hours);
  const hourlyRate = policy.byContractType[contractType].overtimeHourlyRate;
  const totalPay = Math.round(safeHours * hourlyRate);

  return {
    contractType,
    hours: safeHours,
    hourlyRate,
    totalPay,
  };
}

/**
 * Estimasi THR sesuai Permenaker No. 6 Tahun 2016:
 * - Masa kerja >= 12 bulan: 1x upah dasar
 * - Masa kerja 1 - 11 bulan: prorata (bulan kerja / 12) x upah dasar
 * - Masa kerja < 1 bulan: belum berhak (0)
 */
export function calculateThrEntitlement(
  contractType: EmploymentContractType,
  joinDateIso: string,
  referenceDateIso: string,
  policy: HrCompensationPolicySetting,
) {
  const tenureMonths = calculateTenureMonths(joinDateIso, referenceDateIso);
  const baseWage = policy.byContractType[contractType].thrBaseWage;

  if (tenureMonths < policy.thrMinTenureMonths) {
    return {
      eligible: false,
      status: "not_eligible" as const,
      tenureMonths,
      baseWage,
      ratio: 0,
      thrAmount: 0,
    };
  }

  if (tenureMonths >= policy.thrFullTenureMonths) {
    return {
      eligible: true,
      status: "full" as const,
      tenureMonths,
      baseWage,
      ratio: 1,
      thrAmount: baseWage,
    };
  }

  const ratio = tenureMonths / policy.thrFullTenureMonths;
  return {
    eligible: true,
    status: "prorated" as const,
    tenureMonths,
    baseWage,
    ratio,
    thrAmount: Math.round(ratio * baseWage),
  };
}