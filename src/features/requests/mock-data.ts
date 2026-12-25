import type {
  HrRequestItem,
  LeaveBalanceSummary,
  RequestType,
  TeamLeaveCalendarItem,
} from "@/features/requests/types";

export const REQUEST_REFERENCE_DATE = "2026-12-25";
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  leave: "Cuti",
  permit: "Izin",
  overtime: "Lembur / SPL",
  attendance_fix: "Koreksi Absen",
};

export const LEAVE_SUBTYPE_LABELS: Record<string, string> = {
  tahunan: "Cuti Tahunan",
  sakit: "Cuti Sakit",
  menikah: "Cuti Menikah",
  melahirkan: "Cuti Melahirkan",
  duka: "Cuti Duka Keluarga",
};

export const PERMIT_CATEGORY_LABELS: Record<string, string> = {
  datang_terlambat: "Datang Terlambat",
  pulang_cepat: "Pulang Cepat",
  urusan_pribadi: "Urusan Pribadi",
  sakit_singkat: "Sakit Singkat",
  keperluan_mendadak: "Keperluan Mendadak",
};

export const ATTENDANCE_ISSUE_LABELS: Record<string, string> = {
  lupa_tap_masuk: "Lupa Tap Masuk",
  lupa_tap_pulang: "Lupa Tap Pulang",
  kendala_mesin_absen: "Kendala Mesin Absen",
  dinas_luar: "Tugas / Dinas Luar",
};

export const MOCK_LEAVE_BALANCE: LeaveBalanceSummary = {
  year: 2026,
  leaveType: "tahunan",
  quotaDays: 12,
  usedDays: 4,
  pendingDays: 2,
  remainingDays: 8,
};

export const MOCK_HR_REQUESTS: readonly HrRequestItem[] = [
  {
    id: "req-001",
    requestNo: "REQ/2026/0001",
    type: "leave",
    requesterId: "emp-current",
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: "dept-wh",
    departmentName: "Warehouse & Logistics (WH)",
    currentLeadName: "Supervisor Gudang",
    status: "approved",
    submittedAt: "2026-12-20T03:00:00.000Z",
    leadWarningAt: "2026-12-21T03:00:00.000Z",
    leadDeadlineAt: "2026-12-22T03:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "leave",
      leaveSubtype: "tahunan",
      startDate: "2026-12-28",
      endDate: "2026-12-29",
      durationDays: 2,
      reason: "Keperluan keluarga akhir tahun di Bandung.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [
      {
        id: "hist-001-a",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Pemohon",
        action: "submit",
        note: "Pengajuan dikirim ke Atasan.",
        createdAt: "2026-12-20T03:00:00.000Z",
      },
      {
        id: "hist-001-b",
        stepLevel: 1,
        actorName: "Supervisor Gudang",
        actorRoleLabel: "Atasan / Lead",
        action: "approve",
        note: "Shift sudah diatur dengan operator cadangan.",
        createdAt: "2026-12-20T06:20:00.000Z",
      },
      {
        id: "hist-001-c",
        stepLevel: 2,
        actorName: "Staf HR & GA",
        actorRoleLabel: "HR / GA",
        action: "approve",
        note: "Saldo cuti tahunan mencukupi. Disetujui final.",
        createdAt: "2026-12-21T02:15:00.000Z",
      },
    ],
    createdAt: "2026-12-20T03:00:00.000Z",
    updatedAt: "2026-12-21T02:15:00.000Z",
  },
  {
    id: "req-002",
    requestNo: "REQ/2026/0002",
    type: "overtime",
    requesterId: "emp-current",
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: "dept-wh",
    departmentName: "Warehouse & Logistics (WH)",
    currentLeadName: "Supervisor Gudang",
    status: "pending_hr",
    submittedAt: "2026-12-24T04:00:00.000Z",
    leadWarningAt: "2026-12-24T07:00:00.000Z",
    leadDeadlineAt: "2026-12-24T10:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "rencana",
      date: "2026-12-26",
      startTime: "17:00",
      endTime: "20:30",
      durationHours: 3.5,
      workDescription:
        "Menyelesaikan perhitungan stok opname tahunan rak A sampai D.",
    },
    attachmentFileName: "jadwal-spl-opname-des2026.pdf",
    attachmentSizeBytes: 428_500,
    rejectReason: null,
    approvalHistory: [
      {
        id: "hist-002-a",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Pemohon",
        action: "submit",
        note: "SPL rencana diajukan.",
        createdAt: "2026-12-24T04:00:00.000Z",
      },
      {
        id: "hist-002-b",
        stepLevel: 1,
        actorName: "Supervisor Gudang",
        actorRoleLabel: "Atasan / Lead",
        action: "approve",
        note: "Target opname membutuhkan tambahan 3.5 jam.",
        createdAt: "2026-12-24T05:30:00.000Z",
      },
    ],
    createdAt: "2026-12-24T04:00:00.000Z",
    updatedAt: "2026-12-24T05:30:00.000Z",
  },
  {
    id: "req-003",
    requestNo: "REQ/2026/0003",
    type: "permit",
    requesterId: "emp-current",
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: "dept-wh",
    departmentName: "Warehouse & Logistics (WH)",
    currentLeadName: "Supervisor Gudang",
    status: "waiting_lead",
    submittedAt: "2026-12-25T07:30:00.000Z",
    leadWarningAt: "2026-12-25T09:30:00.000Z",
    leadDeadlineAt: "2026-12-25T11:30:00.000Z",
    isNearDeadline: true,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "permit",
      permitCategory: "urusan_pribadi",
      date: "2026-12-26",
      startTime: "08:00",
      endTime: "10:30",
      reason: "Mengurus administrasi perpanjangan SIM di Satpas.",
    },
    attachmentFileName: "surat-antrian-satpas.jpg",
    attachmentSizeBytes: 812_300,
    rejectReason: null,
    approvalHistory: [
      {
        id: "hist-003-a",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Pemohon",
        action: "submit",
        note: "Menunggu persetujuan Atasan langsung.",
        createdAt: "2026-12-25T07:30:00.000Z",
      },
      {
        id: "hist-003-b",
        stepLevel: 1,
        actorName: "Sistem SERAK",
        actorRoleLabel: "Otomatis",
        action: "warn",
        note: "Peringatan hampir lewat batas dikirim ke Atasan.",
        createdAt: "2026-12-25T09:30:00.000Z",
      },
    ],
    createdAt: "2026-12-25T07:30:00.000Z",
    updatedAt: "2026-12-25T09:30:00.000Z",
  },
  {
    id: "req-004",
    requestNo: "REQ/2026/0004",
    type: "attendance_fix",
    requesterId: "emp-current",
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: "dept-wh",
    departmentName: "Warehouse & Logistics (WH)",
    currentLeadName: "Supervisor Gudang",
    status: "pending_hr",
    submittedAt: "2026-12-23T06:00:00.000Z",
    leadWarningAt: "2026-12-23T18:00:00.000Z",
    leadDeadlineAt: "2026-12-24T06:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: true,
    escalatedAt: "2026-12-24T06:05:00.000Z",
    payload: {
      kind: "attendance_fix",
      issueCategory: "kendala_mesin_absen",
      date: "2026-12-22",
      expectedClockIn: "07:55",
      expectedClockOut: "17:02",
      reason: "Mesin fingerprint gerbang gudang B offline saat shift pagi.",
    },
    attachmentFileName: "foto-mesin-absen-error.png",
    attachmentSizeBytes: 1_240_100,
    rejectReason: null,
    approvalHistory: [
      {
        id: "hist-004-a",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Pemohon",
        action: "submit",
        note: "Koreksi absen dikirim.",
        createdAt: "2026-12-23T06:00:00.000Z",
      },
      {
        id: "hist-004-b",
        stepLevel: 1,
        actorName: "Sistem SERAK",
        actorRoleLabel: "Eskalasi Otomatis",
        action: "escalate",
        note: "Batas respon Lead (24 jam) terlewati. Tembus otomatis ke HR.",
        createdAt: "2026-12-24T06:05:00.000Z",
      },
    ],
    createdAt: "2026-12-23T06:00:00.000Z",
    updatedAt: "2026-12-24T06:05:00.000Z",
  },
  {
    id: "req-005",
    requestNo: "REQ/2026/0005",
    type: "leave",
    requesterId: "emp-current",
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: "dept-wh",
    departmentName: "Warehouse & Logistics (WH)",
    currentLeadName: "Supervisor Gudang",
    status: "waiting_lead",
    submittedAt: "2026-12-25T02:00:00.000Z",
    leadWarningAt: "2026-12-26T02:00:00.000Z",
    leadDeadlineAt: "2026-12-27T02:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "leave",
      leaveSubtype: "tahunan",
      startDate: "2027-01-04",
      endDate: "2027-01-05",
      durationDays: 2,
      reason: "Istirahat keluarga pasca libur tahun baru.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [
      {
        id: "hist-005-a",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Pemohon",
        action: "submit",
        note: "Pengajuan cuti dikirim ke Atasan.",
        createdAt: "2026-12-25T02:00:00.000Z",
      },
    ],
    createdAt: "2026-12-25T02:00:00.000Z",
    updatedAt: "2026-12-25T02:00:00.000Z",
  },
  {
    id: "req-006",
    requestNo: "REQ/2026/0006",
    type: "overtime",
    requesterId: "emp-current",
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: "dept-wh",
    departmentName: "Warehouse & Logistics (WH)",
    currentLeadName: "Supervisor Gudang",
    status: "rejected",
    submittedAt: "2026-12-15T04:00:00.000Z",
    leadWarningAt: "2026-12-15T07:00:00.000Z",
    leadDeadlineAt: "2026-12-15T10:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "overtime",
      mode: "aktual",
      date: "2026-12-14",
      startTime: "17:00",
      endTime: "19:00",
      durationHours: 2,
      workDescription: "Merapikan palet kosong di area unloading.",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason:
      "Pekerjaan tersebut termasuk jadwal shift harian dan belum ada instruksi SPL sebelum pelaksanaan.",
    approvalHistory: [
      {
        id: "hist-006-a",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Pemohon",
        action: "submit",
        note: "SPL aktual dikirim.",
        createdAt: "2026-12-15T04:00:00.000Z",
      },
      {
        id: "hist-006-b",
        stepLevel: 1,
        actorName: "Supervisor Gudang",
        actorRoleLabel: "Atasan / Lead",
        action: "reject",
        note: "Belum ada instruksi SPL sebelum pelaksanaan.",
        createdAt: "2026-12-15T06:45:00.000Z",
      },
    ],
    createdAt: "2026-12-15T04:00:00.000Z",
    updatedAt: "2026-12-15T06:45:00.000Z",
  },
  {
    id: "req-007",
    requestNo: "REQ/2026/0007",
    type: "permit",
    requesterId: "emp-current",
    requesterNik: "KRY001",
    requesterName: "Operator Gudang",
    departmentId: "dept-wh",
    departmentName: "Warehouse & Logistics (WH)",
    currentLeadName: "Supervisor Gudang",
    status: "cancelled",
    submittedAt: "2026-12-10T01:00:00.000Z",
    leadWarningAt: "2026-12-10T03:00:00.000Z",
    leadDeadlineAt: "2026-12-10T05:00:00.000Z",
    isNearDeadline: false,
    escalatedFromLead: false,
    escalatedAt: null,
    payload: {
      kind: "permit",
      permitCategory: "pulang_cepat",
      date: "2026-12-11",
      startTime: "15:00",
      endTime: "17:00",
      reason: "Jadwal kontrol klinik (dibatalkan karena jadwal pindah minggu depan).",
    },
    attachmentFileName: null,
    attachmentSizeBytes: null,
    rejectReason: null,
    approvalHistory: [
      {
        id: "hist-007-a",
        stepLevel: 1,
        actorName: "Operator Gudang",
        actorRoleLabel: "Pemohon",
        action: "cancel",
        note: "Dibatalkan oleh pemohon sebelum diproses.",
        createdAt: "2026-12-10T02:10:00.000Z",
      },
    ],
    createdAt: "2026-12-10T01:00:00.000Z",
    updatedAt: "2026-12-10T02:10:00.000Z",
  },
];

export const MOCK_TEAM_LEAVE_CALENDAR: readonly TeamLeaveCalendarItem[] = [
  {
    id: "cal-001",
    employeeNik: "KRY014",
    employeeName: "Rizky Pratama",
    jobTitle: "Operator Forklift",
    departmentName: "Warehouse & Logistics (WH)",
    leaveSubtype: "Cuti Tahunan",
    startDate: "2026-12-23",
    endDate: "2026-12-24",
    durationDays: 2,
    status: "approved",
  },
  {
    id: "cal-002",
    employeeNik: "KRY001",
    employeeName: "Operator Gudang",
    jobTitle: "Warehouse Operator",
    departmentName: "Warehouse & Logistics (WH)",
    leaveSubtype: "Cuti Tahunan",
    startDate: "2026-12-28",
    endDate: "2026-12-29",
    durationDays: 2,
    status: "approved",
  },
  {
    id: "cal-003",
    employeeNik: "KRY022",
    employeeName: "Agus Saputra",
    jobTitle: "Admin Gudang",
    departmentName: "Warehouse & Logistics (WH)",
    leaveSubtype: "Cuti Tahunan",
    startDate: "2026-12-29",
    endDate: "2026-12-31",
    durationDays: 3,
    status: "approved",
  },
  {
    id: "cal-004",
    employeeNik: "KRY019",
    employeeName: "Rina Wijaya",
    jobTitle: "Staff QC Incoming",
    departmentName: "Warehouse & Logistics (WH)",
    leaveSubtype: "Cuti Sakit",
    startDate: "2026-12-24",
    endDate: "2026-12-26",
    durationDays: 3,
    status: "pending_hr",
  },
  {
    id: "cal-005",
    employeeNik: "KRY025",
    employeeName: "Hendro Kusumo",
    jobTitle: "Picker & Packer",
    departmentName: "Warehouse & Logistics (WH)",
    leaveSubtype: "Cuti Tahunan",
    startDate: "2027-01-04",
    endDate: "2027-01-06",
    durationDays: 3,
    status: "waiting_lead",
  },
  {
    id: "cal-006",
    employeeNik: "KRY011",
    employeeName: "Taufik Hidayat",
    jobTitle: "Koordinator Pengiriman",
    departmentName: "Warehouse & Logistics (WH)",
    leaveSubtype: "Cuti Menikah",
    startDate: "2026-12-18",
    endDate: "2026-12-20",
    durationDays: 3,
    status: "approved",
  },
];

export function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) {
    return "0 KB";
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function calculateInclusiveDays(
  startIso: string,
  endIso: string,
): number {
  if (!startIso || !endIso || endIso < startIso) {
    return 0;
  }
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  const start = Date.UTC(sy ?? 2026, (sm ?? 1) - 1, sd ?? 1);
  const end = Date.UTC(ey ?? 2026, (em ?? 1) - 1, ed ?? 1);
  return Math.round((end - start) / 86_400_000) + 1;
}

export function calculateTimeDurationHours(
  startTime: string,
  endTime: string,
): number {
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  if (
    sh === undefined ||
    sm === undefined ||
    eh === undefined ||
    em === undefined
  ) {
    return 0;
  }
  const startMinutes = sh * 60 + sm;
  const endMinutes = eh * 60 + em;
  if (endMinutes <= startMinutes) {
    return 0;
  }
  return Number(((endMinutes - startMinutes) / 60).toFixed(2));
}
