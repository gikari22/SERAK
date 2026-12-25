import {
  DEFAULT_ASSET_LOAN_POLICY,
  type AssetLoanPolicySetting,
} from "@/shared/constants/defaults";
import type {
  AssetCatalogItem,
  AssetCategoryRecord,
  AssetLoanRecord,
  LoanFinePreview,
} from "@/features/assets/types";

export const MOCK_REFERENCE_DATE = "2026-12-25";

export const MOCK_ASSET_POLICY: AssetLoanPolicySetting = {
  ...DEFAULT_ASSET_LOAN_POLICY,
};

export const MOCK_ASSET_CATEGORIES: readonly AssetCategoryRecord[] = [
  {
    id: "cat-it-scanner",
    name: "Perangkat IT & Scanner",
    dailyFineOverride: 25000,
    maxLoanDaysOverride: 7,
    gracePeriodDaysOverride: 0,
  },
  {
    id: "cat-wh-k3",
    name: "Peralatan Gudang & K3",
    dailyFineOverride: null, // Mengikuti tarif global Rp 10.000/hari
    maxLoanDaysOverride: null,
    gracePeriodDaysOverride: null,
  },
  {
    id: "cat-ops-ga",
    name: "Inventaris Operasional & GA",
    dailyFineOverride: null,
    maxLoanDaysOverride: 5,
    gracePeriodDaysOverride: 1,
  },
];

export const MOCK_ASSETS: readonly AssetCatalogItem[] = [
  {
    id: "ast-001",
    code: "AST-IT-001",
    name: "Barcode Scanner Zebra DS2278",
    categoryId: "cat-it-scanner",
    categoryName: "Perangkat IT & Scanner",
    status: "dipinjam",
    conditionNote: "Lengkap dengan cradle USB dan baterai cadangan.",
    createdAt: "2026-01-12T03:00:00.000Z",
    updatedAt: "2026-12-14T08:00:00.000Z",
  },
  {
    id: "ast-002",
    code: "AST-IT-002",
    name: "Laptop ThinkPad L14 Lapangan",
    categoryId: "cat-it-scanner",
    categoryName: "Perangkat IT & Scanner",
    status: "tersedia",
    conditionNote: "Unit prima, charger 65W & tas kerja termasuk.",
    createdAt: "2026-02-05T03:00:00.000Z",
    updatedAt: "2026-12-20T09:15:00.000Z",
  },
  {
    id: "ast-003",
    code: "AST-IT-003",
    name: "Tablet Android Stok Opname 10\"",
    categoryId: "cat-it-scanner",
    categoryName: "Perangkat IT & Scanner",
    status: "tersedia",
    conditionNote: "Sudah terpasang pelindung karet dan aplikasi scanner.",
    createdAt: "2026-03-10T04:00:00.000Z",
    updatedAt: "2026-12-22T06:00:00.000Z",
  },
  {
    id: "ast-004",
    code: "AST-WH-001",
    name: "Hand Pallet Hydraulic 2.5 Ton",
    categoryId: "cat-wh-k3",
    categoryName: "Peralatan Gudang & K3",
    status: "dipinjam",
    conditionNote: "Roda nilon telah diganti November 2026.",
    createdAt: "2025-11-18T02:00:00.000Z",
    updatedAt: "2026-12-23T02:30:00.000Z",
  },
  {
    id: "ast-005",
    code: "AST-WH-002",
    name: "Timbangan Digital Lantai 300 kg",
    categoryId: "cat-wh-k3",
    categoryName: "Peralatan Gudang & K3",
    status: "tersedia",
    conditionNote: "Terkalibrasi 01 Des 2026.",
    createdAt: "2025-10-04T02:00:00.000Z",
    updatedAt: "2026-12-01T07:00:00.000Z",
  },
  {
    id: "ast-006",
    code: "AST-WH-003",
    name: "Set Helm & Rompi Safety Visitor (5 pcs)",
    categoryId: "cat-wh-k3",
    categoryName: "Peralatan Gudang & K3",
    status: "tersedia",
    conditionNote: "Dibersihkan rutin setiap Jumat.",
    createdAt: "2026-04-02T02:00:00.000Z",
    updatedAt: "2026-12-19T10:00:00.000Z",
  },
  {
    id: "ast-007",
    code: "AST-WH-004",
    name: "Label Printer Thermal Gudang B",
    categoryId: "cat-wh-k3",
    categoryName: "Peralatan Gudang & K3",
    status: "rusak",
    conditionNote: "Printhead bergaris putih, menunggu sparepart vendor GA.",
    createdAt: "2025-08-22T02:00:00.000Z",
    updatedAt: "2026-12-18T11:30:00.000Z",
  },
  {
    id: "ast-008",
    code: "AST-GA-001",
    name: "Proyektor Portabel Ruang Training",
    categoryId: "cat-ops-ga",
    categoryName: "Inventaris Operasional & GA",
    status: "tersedia",
    conditionNote: "Termasuk kabel HDMI 5 meter dan remote.",
    createdAt: "2026-05-14T03:00:00.000Z",
    updatedAt: "2026-12-21T08:00:00.000Z",
  },
];

export const MOCK_ASSET_LOANS: readonly AssetLoanRecord[] = [
  {
    id: "loan-001",
    loanNo: "PINJ/2026/0001",
    employeeId: "emp-002",
    borrowerNik: "KRY014",
    borrowerName: "Rizky Pratama",
    borrowerDepartment: "Warehouse & Logistics (WH)",
    assetId: "ast-004",
    assetCode: "AST-WH-001",
    assetName: "Hand Pallet Hydraulic 2.5 Ton",
    categoryId: "cat-wh-k3",
    categoryName: "Peralatan Gudang & K3",
    dateBorrow: "2026-12-23",
    dateDue: "2026-12-28",
    dateReturn: null,
    status: "dipinjam",
    notes: "Bongkar muat kontainer bahan baku area dermaga 2.",
    dailyFineSnapshot: null,
    lateDaysSnapshot: null,
    fineAmountSnapshot: null,
    confirmedByName: "Staf HR & GA",
    returnedByName: null,
    createdAt: "2026-12-23T02:30:00.000Z",
    updatedAt: "2026-12-23T02:30:00.000Z",
  },
  {
    id: "loan-002",
    loanNo: "PINJ/2026/0002",
    employeeId: "emp-003",
    borrowerNik: "KRY001",
    borrowerName: "Operator Gudang",
    borrowerDepartment: "Warehouse & Logistics (WH)",
    assetId: "ast-001",
    assetCode: "AST-IT-001",
    assetName: "Barcode Scanner Zebra DS2278",
    categoryId: "cat-it-scanner",
    categoryName: "Perangkat IT & Scanner",
    dateBorrow: "2026-12-14",
    dateDue: "2026-12-21",
    dateReturn: null,
    status: "terlambat",
    notes: "Stok opname rak C dan D gudang transit.",
    dailyFineSnapshot: null,
    lateDaysSnapshot: null,
    fineAmountSnapshot: null,
    confirmedByName: "Staf HR & GA",
    returnedByName: null,
    createdAt: "2026-12-14T08:00:00.000Z",
    updatedAt: "2026-12-22T00:05:00.000Z",
  },
  {
    id: "loan-003",
    loanNo: "PINJ/2026/0003",
    employeeId: "emp-004",
    borrowerNik: "KRY021",
    borrowerName: "Siti Rahmawati",
    borrowerDepartment: "Operations (OPS)",
    assetId: "ast-002",
    assetCode: "AST-IT-002",
    assetName: "Laptop ThinkPad L14 Lapangan",
    categoryId: "cat-it-scanner",
    categoryName: "Perangkat IT & Scanner",
    dateBorrow: "2026-12-10",
    dateDue: "2026-12-16",
    dateReturn: "2026-12-16",
    status: "dikembalikan",
    notes: "Audit stok cabang Cikarang.",
    dailyFineSnapshot: 25000,
    lateDaysSnapshot: 0,
    fineAmountSnapshot: 0,
    confirmedByName: "Staf HR & GA",
    returnedByName: "Staf HR & GA",
    createdAt: "2026-12-10T03:00:00.000Z",
    updatedAt: "2026-12-16T09:00:00.000Z",
  },
  {
    id: "loan-004",
    loanNo: "PINJ/2026/0004",
    employeeId: "emp-005",
    borrowerNik: "KRY009",
    borrowerName: "Budi Santoso",
    borrowerDepartment: "Operations (OPS)",
    assetId: "ast-008",
    assetCode: "AST-GA-001",
    assetName: "Proyektor Portabel Ruang Training",
    categoryId: "cat-ops-ga",
    categoryName: "Inventaris Operasional & GA",
    dateBorrow: "2026-12-01",
    dateDue: "2026-12-05",
    dateReturn: "2026-12-08",
    status: "dikembalikan",
    notes: "Briefing K3 kontraktor eksternal.",
    dailyFineSnapshot: 10000,
    lateDaysSnapshot: 2, // 3 hari lewat dikurangi grace period kategori 1 hari
    fineAmountSnapshot: 20000,
    confirmedByName: "Staf HR & GA",
    returnedByName: "Staf HR & GA",
    createdAt: "2026-12-01T02:00:00.000Z",
    updatedAt: "2026-12-08T10:15:00.000Z",
  },
  {
    id: "loan-005",
    loanNo: "PINJ/2026/0005",
    employeeId: "emp-006",
    borrowerNik: "SPV001",
    borrowerName: "Supervisor Gudang",
    borrowerDepartment: "Warehouse & Logistics (WH)",
    assetId: "ast-003",
    assetCode: "AST-IT-003",
    assetName: "Tablet Android Stok Opname 10\"",
    categoryId: "cat-it-scanner",
    categoryName: "Perangkat IT & Scanner",
    dateBorrow: "2026-12-26",
    dateDue: "2026-12-30",
    dateReturn: null,
    status: "draft",
    notes: "Menunggu konfirmasi serah terima fisik oleh GA.",
    dailyFineSnapshot: null,
    lateDaysSnapshot: null,
    fineAmountSnapshot: null,
    confirmedByName: null,
    returnedByName: null,
    createdAt: "2026-12-24T09:15:00.000Z",
    updatedAt: "2026-12-24T09:15:00.000Z",
  },
  {
    id: "loan-006",
    loanNo: "PINJ/2026/0006",
    employeeId: "emp-007",
    borrowerNik: "KRY018",
    borrowerName: "Dewi Lestari",
    borrowerDepartment: "Operations (OPS)",
    assetId: "ast-001",
    assetCode: "AST-IT-001",
    assetName: "Barcode Scanner Zebra DS2278",
    categoryId: "cat-it-scanner",
    categoryName: "Perangkat IT & Scanner",
    dateBorrow: "2026-12-14",
    dateDue: "2026-12-18",
    dateReturn: null,
    status: "dibatalkan",
    notes: "Dibatalkan otomatis karena aset sudah dikonfirmasi ke peminjam lain (anti double-borrow).",
    dailyFineSnapshot: null,
    lateDaysSnapshot: null,
    fineAmountSnapshot: null,
    confirmedByName: null,
    returnedByName: null,
    createdAt: "2026-12-14T07:50:00.000Z",
    updatedAt: "2026-12-14T08:00:00.000Z",
  },
];

function parseIsoDateUtc(dateIso: string): number {
  const [year, month, day] = dateIso.split("-").map(Number);
  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

export function diffDaysBetweenDates(startIso: string, endIso: string): number {
  const msPerDay = 86_400_000;
  return Math.round((parseIsoDateUtc(endIso) - parseIsoDateUtc(startIso)) / msPerDay);
}

/**
 * Formula denda dinamis sesuai TRD §3.4:
 * - late_days = GREATEST(0, (comparison_date - date_due) - grace_period_days)
 * - tarif = COALESCE(category.daily_fine_override, policy.default_daily_fine)
 * - fine_amount = fine_enabled ? late_days * tarif : 0
 */
export function calculateLoanFinePreview({
  dateDue,
  comparisonDate,
  policy,
  category,
}: {
  dateDue: string;
  comparisonDate: string;
  policy: AssetLoanPolicySetting;
  category?: AssetCategoryRecord | null;
}): LoanFinePreview {
  const effectiveDailyFine =
    category?.dailyFineOverride ?? policy.defaultDailyFine;
  const maxLoanDays = category?.maxLoanDaysOverride ?? policy.maxLoanDays;
  const gracePeriodDays =
    category?.gracePeriodDaysOverride ?? policy.gracePeriodDays;

  const rawOverdueDays = Math.max(
    0,
    diffDaysBetweenDates(dateDue, comparisonDate),
  );
  const lateDays = Math.max(0, rawOverdueDays - gracePeriodDays);
  const fineAmount = policy.fineEnabled ? lateDays * effectiveDailyFine : 0;

  return {
    rawOverdueDays,
    gracePeriodDays,
    lateDays,
    effectiveDailyFine,
    fineEnabled: policy.fineEnabled,
    fineAmount,
    maxLoanDays,
    isOverdue: rawOverdueDays > 0,
  };
}
