import {
  DEFAULT_HR_COMPENSATION_POLICY,
  type EmploymentContractType,
  type HrCompensationPolicySetting,
} from "@/shared/constants/defaults";

export const INDONESIAN_MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

function parseIsoDateUtc(isoDate: string): { year: number; month: number; day: number } {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) {
    throw new Error(`Format tanggal tidak valid: ${isoDate}`);
  }
  return { year: y, month: m, day: d };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

function daysInMonthUtc(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function formatIndonesianDate(isoDate: string): string {
  const { year, month, day } = parseIsoDateUtc(isoDate);
  const monthName = INDONESIAN_MONTH_NAMES[month - 1] ?? String(month);
  return `${day} ${monthName} ${year}`;
}

function addMonthsIso(isoDate: string, monthsToAdd: number): string {
  const { year, month, day } = parseIsoDateUtc(isoDate);
  const totalMonths = year * 12 + (month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const clampedDay = Math.min(day, daysInMonthUtc(targetYear, targetMonth));
  return formatIsoDate(targetYear, targetMonth, clampedDay);
}

/**
 * Menormalkan object policy HR dari database agar field baru seperti `payrollCutoffDay`
 * selalu memiliki nilai default yang aman (fallback 30).
 */
export function normalizeHrCompensationPolicy(
  raw: Partial<HrCompensationPolicySetting> | null | undefined,
): HrCompensationPolicySetting {
  const rawCutoff = raw?.payrollCutoffDay;
  const payrollCutoffDay =
    typeof rawCutoff === "number" &&
    Number.isInteger(rawCutoff) &&
    rawCutoff >= 1 &&
    rawCutoff <= 31
      ? rawCutoff
      : DEFAULT_HR_COMPENSATION_POLICY.payrollCutoffDay;

  return {
    ...DEFAULT_HR_COMPENSATION_POLICY,
    ...(raw ?? {}),
    payrollCutoffDay,
    byContractType: {
      harian_lepas: {
        ...DEFAULT_HR_COMPENSATION_POLICY.byContractType.harian_lepas,
        ...(raw?.byContractType?.harian_lepas ?? {}),
      },
      pkwt: {
        ...DEFAULT_HR_COMPENSATION_POLICY.byContractType.pkwt,
        ...(raw?.byContractType?.pkwt ?? {}),
      },
      pkwtt: {
        ...DEFAULT_HR_COMPENSATION_POLICY.byContractType.pkwtt,
        ...(raw?.byContractType?.pkwtt ?? {}),
      },
    },
  };
}

export interface PayrollCutoffPeriod {
  year: number;
  month: number;
  cutoffDay: number;
  startDate: string;
  endDate: string;
  label: string;
}

/**
 * Menghitung rentang periode tutup buku (cut-off) bulanan untuk (year, month)
 * berdasarkan `cutoffDay` (1–31), dengan clamping aman untuk bulan pendek
 * (seperti Februari 28/29 hari) sehingga tidak pernah menghasilkan tanggal invalid
 * atau overlap antar bulan.
 */
export function getPayrollCutoffPeriod({
  year,
  month,
  cutoffDay,
}: {
  year: number;
  month: number;
  cutoffDay: number;
}): PayrollCutoffPeriod {
  if (!Number.isInteger(year) || year < 1970 || year > 9999) {
    throw new Error(`Tahun tidak valid: ${year}`);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Bulan tidak valid: ${month}`);
  }

  const safeCutoffDay = Number.isFinite(cutoffDay)
    ? Math.min(31, Math.max(1, Math.trunc(cutoffDay)))
    : DEFAULT_HR_COMPENSATION_POLICY.payrollCutoffDay;

  const currentMonthDays = daysInMonthUtc(year, month);
  const endDay = Math.min(safeCutoffDay, currentMonthDays);
  const endDate = formatIsoDate(year, month, endDay);

  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevMonthDays = daysInMonthUtc(prevYear, prevMonth);
  const prevEndDay = Math.min(safeCutoffDay, prevMonthDays);

  const startUtc = new Date(Date.UTC(prevYear, prevMonth - 1, prevEndDay + 1));
  const startDate = formatIsoDate(
    startUtc.getUTCFullYear(),
    startUtc.getUTCMonth() + 1,
    startUtc.getUTCDate(),
  );

  const monthName = INDONESIAN_MONTH_NAMES[month - 1] ?? String(month);

  return {
    year,
    month,
    cutoffDay: safeCutoffDay,
    startDate,
    endDate,
    label: `${monthName} ${year}`,
  };
}

export interface AnnualLeaveStatusExplanation {
  eligible: boolean;
  reasonTitle: string;
  reasonDetail: string;
  eligibleFromIso: string | null;
  resetDateIso: string | null;
}

/**
 * Menjelaskan status hak cuti tahunan karyawan secara transparan:
 * - Harian Lepas: belum termasuk skema cuti tahunan.
 * - PKWT / PKWTT < 12 bulan: masa kerja saat ini & tanggal pasti hak cuti 12 hari mulai aktif.
 * - PKWT / PKWTT >= 12 bulan: sisa jatah & jadwal reset tahunan (31 Des / 1 Jan tahun berikutnya).
 */
export function explainAnnualLeaveStatus({
  contractType,
  joinDateIso,
  referenceDateIso,
  entitledDays,
  usedDays,
}: {
  contractType: EmploymentContractType;
  joinDateIso: string;
  referenceDateIso: string;
  entitledDays: number;
  usedDays: number;
}): AnnualLeaveStatusExplanation {
  if (contractType === "harian_lepas") {
    return {
      eligible: false,
      reasonTitle: "Status Harian Lepas belum termasuk cuti tahunan",
      reasonDetail:
        "Karyawan dengan status kontrak Harian Lepas belum termasuk dalam skema jatah cuti tahunan berbayar.",
      eligibleFromIso: null,
      resetDateIso: null,
    };
  }

  const tenureMonths = calculateTenureMonths(joinDateIso, referenceDateIso);
  const eligibleFromIso = addMonthsIso(joinDateIso, 12);

  if (tenureMonths < 12) {
    return {
      eligible: false,
      reasonTitle: `Masa kerja ${tenureMonths} bulan (minimal 12 bulan)`,
      reasonDetail: `Hak cuti tahunan 12 hari mulai aktif pada ${formatIndonesianDate(eligibleFromIso)} setelah masa kerja genap 12 bulan.`,
      eligibleFromIso,
      resetDateIso: null,
    };
  }

  const { year: refYear } = parseIsoDateUtc(referenceDateIso);
  const safeEntitled = Math.max(0, entitledDays);
  const safeUsed = Math.max(0, usedDays);
  const remaining = Math.max(0, safeEntitled - safeUsed);
  const resetDateIso = formatIsoDate(refYear + 1, 1, 1);

  return {
    eligible: true,
    reasonTitle: `Berhak cuti tahunan · Sisa ${remaining} dari ${safeEntitled} hari`,
    reasonDetail: `Berlaku hingga 31 Desember ${refYear} dan reset otomatis pada 1 Januari ${refYear + 1}.`,
    eligibleFromIso,
    resetDateIso,
  };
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