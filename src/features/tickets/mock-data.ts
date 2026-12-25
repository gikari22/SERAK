import type {
  TicketAssigneeOption,
  TicketDepartmentOption,
  TicketItem,
  TicketPriority,
  TicketSlaStatus,
  TicketStatus,
} from "@/features/tickets/types";

export const MOCK_TICKET_REFERENCE_NOW = "2026-12-25T10:00:00.000Z";
export const MAX_TICKET_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Terbuka",
  in_progress: "Sedang Dikerjakan",
  waiting: "Menunggu Pihak Lain",
  resolved: "Selesai",
  closed: "Ditutup",
};

export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: "Rendah",
  medium: "Normal",
  high: "Tinggi",
  urgent: "Darurat",
};

export const MOCK_TICKET_DEPARTMENTS: readonly TicketDepartmentOption[] = [
  { id: "dept-it", code: "IT", name: "Information Technology" },
  {
    id: "dept-hrga",
    code: "HRGA",
    name: "Human Resources & General Affairs",
  },
  { id: "dept-wh", code: "WH", name: "Warehouse & Logistics" },
  { id: "dept-ops", code: "OPS", name: "Operations" },
];

export const MOCK_TICKET_ASSIGNEES: readonly TicketAssigneeOption[] = [
  {
    id: "pic-it-1",
    nik: "ADM001",
    fullName: "Admin Sistem SERAK",
    departmentCode: "IT",
  },
  {
    id: "pic-it-2",
    nik: "IT004",
    fullName: "Bagas Pratomo",
    departmentCode: "IT",
  },
  {
    id: "pic-hrga-1",
    nik: "HRG001",
    fullName: "Staf HR & GA",
    departmentCode: "HRGA",
  },
  {
    id: "pic-wh-1",
    nik: "SPV001",
    fullName: "Supervisor Gudang",
    departmentCode: "WH",
  },
  {
    id: "pic-ops-1",
    nik: "SPV002",
    fullName: "Ardiansyah Putra",
    departmentCode: "OPS",
  },
];

export const MOCK_TICKET_CATEGORIES: readonly string[] = [
  "Jaringan & Perangkat IT",
  "Perbaikan Fasilitas / GA",
  "Selisih Stok / Dokumen ERP",
  "K3 & Keselamatan Kerja",
  "Administrasi HR",
];

/**
 * Menghitung status SLA tiket mengacu pada `docs/DESIGN.md` §2.2.D:
 * - Lewat SLA (`overdue`): melewati `slaDueAt` (untuk tiket belum selesai/tutup, atau diselesaikan terlambat)
 * - Segera Jatuh Tempo (`warning`): sisa waktu < 25% dari total window SLA
 * - Dalam SLA (`on_track`): selain kondisi di atas
 */
export function computeTicketSlaStatus({
  createdAt,
  slaDueAt,
  resolvedAt,
  closedAt,
  status,
  referenceNowIso = MOCK_TICKET_REFERENCE_NOW,
}: {
  createdAt: string;
  slaDueAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
  status: TicketStatus;
  referenceNowIso?: string;
}): TicketSlaStatus {
  const createdMs = Date.parse(createdAt);
  const dueMs = Date.parse(slaDueAt);
  const compareIso =
    status === "resolved" || status === "closed"
      ? (resolvedAt ?? closedAt ?? referenceNowIso)
      : referenceNowIso;
  const compareMs = Date.parse(compareIso);

  if (compareMs > dueMs) {
    return "overdue";
  }
  if (status === "resolved" || status === "closed") {
    return "on_track";
  }
  const totalWindow = Math.max(1, dueMs - createdMs);
  const remaining = dueMs - compareMs;
  if (remaining / totalWindow < 0.25) {
    return "warning";
  }
  return "on_track";
}

export const MOCK_TICKETS: readonly TicketItem[] = [
  {
    id: "tkt-001",
    ticketNo: "TKT/2026/0001",
    reporterId: "emp-kry-01",
    reporterNik: "KRY001",
    reporterName: "Operator Gudang",
    sourceDepartmentCode: "WH",
    sourceDepartmentName: "Warehouse & Logistics",
    targetDepartmentId: "dept-it",
    targetDepartmentCode: "IT",
    targetDepartmentName: "Information Technology",
    assigneeId: "pic-it-2",
    assigneeNik: "IT004",
    assigneeName: "Bagas Pratomo",
    category: "Jaringan & Perangkat IT",
    priority: "urgent",
    status: "in_progress",
    title: "Access point Wi-Fi Gudang B terputus total",
    description:
      "Sejak pukul 07:30 WIB, 3 scanner barcode di rak C dan D gagal sinkron ke sistem karena sinyal Wi-Fi Gudang B tidak muncul.",
    attachmentFileName: "indikator-ap-gudang-b.jpg",
    attachmentSizeBytes: 945_000,
    erpRefNumber: null,
    slaDueAt: "2026-12-25T10:45:00.000Z", // Sisa 45 menit dari 4 jam (<25%) -> warning
    resolvedAt: null,
    closedAt: null,
    comments: [
      {
        id: "cmt-001-a",
        ticketId: "tkt-001",
        authorId: "pic-it-2",
        authorNik: "IT004",
        authorName: "Bagas Pratomo",
        authorDepartmentCode: "IT",
        body: "Sedang pengecekan port PoE switch utama di panel ruang server gudang. Estimasi selesai 45 menit.",
        attachmentFileName: null,
        attachmentSizeBytes: null,
        createdAt: "2026-12-25T07:20:00.000Z",
      },
      {
        id: "cmt-001-b",
        ticketId: "tkt-001",
        authorId: "emp-kry-01",
        authorNik: "KRY001",
        authorName: "Operator Gudang",
        authorDepartmentCode: "WH",
        body: "Terima kasih, sementara kami catat manual nomor palet sampai Wi-Fi normal kembali.",
        attachmentFileName: null,
        attachmentSizeBytes: null,
        createdAt: "2026-12-25T07:40:00.000Z",
      },
    ],
    createdAt: "2026-12-25T06:45:00.000Z",
    updatedAt: "2026-12-25T07:40:00.000Z",
  },
  {
    id: "tkt-002",
    ticketNo: "TKT/2026/0002",
    reporterId: "emp-spv-1",
    reporterNik: "SPV001",
    reporterName: "Supervisor Gudang",
    sourceDepartmentCode: "WH",
    sourceDepartmentName: "Warehouse & Logistics",
    targetDepartmentId: "dept-hrga",
    targetDepartmentCode: "HRGA",
    targetDepartmentName: "Human Resources & General Affairs",
    assigneeId: "pic-hrga-1",
    assigneeNik: "HRG001",
    assigneeName: "Staf HR & GA",
    category: "Perbaikan Fasilitas / GA",
    priority: "high",
    status: "waiting",
    title: "Pintu rolling door dermaga 1 macet separuh",
    description:
      "Motor pengangkat rolling door dermaga 1 bunyi kasar dan berhenti di ketinggian 1.5 meter sehingga truk box tidak bisa sandar.",
    attachmentFileName: "rolling-door-dermaga1.jpg",
    attachmentSizeBytes: 1_510_000,
    erpRefNumber: "PR/GA/2026/0312",
    slaDueAt: "2026-12-24T09:00:00.000Z", // Sudah lewat -> overdue
    resolvedAt: null,
    closedAt: null,
    comments: [
      {
        id: "cmt-002-a",
        ticketId: "tkt-002",
        authorId: "pic-hrga-1",
        authorNik: "HRG001",
        authorName: "Staf HR & GA",
        authorDepartmentCode: "HRGA",
        body: "Purchase Requisition sparepart rantai penggerak sudah dibuat di ERP (PR/GA/2026/0312). Menunggu kedatangan teknisi vendor.",
        attachmentFileName: "estimasi-vendor-pintu.pdf",
        attachmentSizeBytes: 318_000,
        createdAt: "2026-12-24T05:00:00.000Z",
      },
    ],
    createdAt: "2026-12-23T09:00:00.000Z",
    updatedAt: "2026-12-24T05:00:00.000Z",
  },
  {
    id: "tkt-003",
    ticketNo: "TKT/2026/0003",
    reporterId: "emp-kry-14",
    reporterNik: "KRY014",
    reporterName: "Rizky Pratama",
    sourceDepartmentCode: "WH",
    sourceDepartmentName: "Warehouse & Logistics",
    targetDepartmentId: "dept-ops",
    targetDepartmentCode: "OPS",
    targetDepartmentName: "Operations",
    assigneeId: "pic-ops-1",
    assigneeNik: "SPV002",
    assigneeName: "Ardiansyah Putra",
    category: "Selisih Stok / Dokumen ERP",
    priority: "medium",
    status: "open",
    title: "Selisih kuantitas surat jalan bahan kemasan batch 44",
    description:
      "Pada dokumen ERP tercatat 500 roll stretch film, namun hasil terima fisik hanya 485 roll (kurang 15 roll).",
    attachmentFileName: "surat-jalan-batch44.png",
    attachmentSizeBytes: 760_400,
    erpRefNumber: "PO/ERP/2026/0841",
    slaDueAt: "2026-12-27T04:00:00.000Z", // Aman -> on_track
    resolvedAt: null,
    closedAt: null,
    comments: [],
    createdAt: "2026-12-25T04:00:00.000Z",
    updatedAt: "2026-12-25T04:00:00.000Z",
  },
  {
    id: "tkt-004",
    ticketNo: "TKT/2026/0004",
    reporterId: "emp-kry-21",
    reporterNik: "KRY021",
    reporterName: "Siti Rahmawati",
    sourceDepartmentCode: "OPS",
    sourceDepartmentName: "Operations",
    targetDepartmentId: "dept-it",
    targetDepartmentCode: "IT",
    targetDepartmentName: "Information Technology",
    assigneeId: "pic-it-1",
    assigneeNik: "ADM001",
    assigneeName: "Admin Sistem SERAK",
    category: "Jaringan & Perangkat IT",
    priority: "medium",
    status: "in_progress",
    title: "Printer label thermal tidak mencetak barcode tajam",
    description:
      "Garis barcode pada label pengiriman sering putus sehingga tidak terbaca oleh scanner kurir.",
    attachmentFileName: "contoh-label-putus.jpg",
    attachmentSizeBytes: 620_000,
    erpRefNumber: "MO/WH/2026/0119",
    slaDueAt: "2026-12-26T08:00:00.000Z", // on_track
    resolvedAt: null,
    closedAt: null,
    comments: [
      {
        id: "cmt-004-a",
        ticketId: "tkt-004",
        authorId: "pic-it-1",
        authorNik: "ADM001",
        authorName: "Admin Sistem SERAK",
        authorDepartmentCode: "IT",
        body: "Printhead sudah dibersihkan dengan alkohol isopropil; sedang uji cetak 20 lembar label.",
        attachmentFileName: null,
        attachmentSizeBytes: null,
        createdAt: "2026-12-24T11:30:00.000Z",
      },
    ],
    createdAt: "2026-12-24T08:00:00.000Z",
    updatedAt: "2026-12-24T11:30:00.000Z",
  },
  {
    id: "tkt-005",
    ticketNo: "TKT/2026/0005",
    reporterId: "emp-kry-09",
    reporterNik: "KRY009",
    reporterName: "Budi Santoso",
    sourceDepartmentCode: "OPS",
    sourceDepartmentName: "Operations",
    targetDepartmentId: "dept-hrga",
    targetDepartmentCode: "HRGA",
    targetDepartmentName: "Human Resources & General Affairs",
    assigneeId: "pic-hrga-1",
    assigneeNik: "HRG001",
    assigneeName: "Staf HR & GA",
    category: "K3 & Keselamatan Kerja",
    priority: "low",
    status: "resolved",
    title: "Penggantian rambu jalur forklift yang pudar di gang 3",
    description:
      "Cat marka kuning jalur forklift di persimpangan gang 3 mulai pudar dan perlu pengecatan ulang.",
    attachmentFileName: null,
    attachmentSizeBytes: null,
    erpRefNumber: null,
    slaDueAt: "2026-12-28T02:00:00.000Z",
    resolvedAt: "2026-12-24T15:00:00.000Z",
    closedAt: null,
    comments: [
      {
        id: "cmt-005-a",
        ticketId: "tkt-005",
        authorId: "pic-hrga-1",
        authorNik: "HRG001",
        authorName: "Staf HR & GA",
        authorDepartmentCode: "HRGA",
        body: "Marka kuning dan stiker reflektif sudah dipasang ulang oleh tim maintenance.",
        attachmentFileName: "marka-gang3-selesai.jpg",
        attachmentSizeBytes: 890_200,
        createdAt: "2026-12-24T15:00:00.000Z",
      },
    ],
    createdAt: "2026-12-23T02:00:00.000Z",
    updatedAt: "2026-12-24T15:00:00.000Z",
  },
  {
    id: "tkt-006",
    ticketNo: "TKT/2026/0006",
    reporterId: "emp-kry-18",
    reporterNik: "KRY018",
    reporterName: "Dewi Lestari",
    sourceDepartmentCode: "OPS",
    sourceDepartmentName: "Operations",
    targetDepartmentId: "dept-wh",
    targetDepartmentCode: "WH",
    targetDepartmentName: "Warehouse & Logistics",
    assigneeId: "pic-wh-1",
    assigneeNik: "SPV001",
    assigneeName: "Supervisor Gudang",
    category: "Selisih Stok / Dokumen ERP",
    priority: "high",
    status: "open",
    title: "Konfirmasi jadwal pengiriman urgent cabang Bekasi",
    description:
      "Customer meminta pengiriman maju 1 hari; mohon verifikasi kesiapan palet di gudang jadi sebelum pukul 14:00 WIB.",
    attachmentFileName: null,
    attachmentSizeBytes: null,
    erpRefNumber: "SO/ERP/2026/1924",
    slaDueAt: "2026-12-25T13:00:00.000Z", // 3 jam tersisa dari 24 jam -> warning
    resolvedAt: null,
    closedAt: null,
    comments: [],
    createdAt: "2026-12-24T13:00:00.000Z",
    updatedAt: "2026-12-24T13:00:00.000Z",
  },
];
