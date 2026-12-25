import type { NotificationRecord } from "@/features/notifications/types";

export const MOCK_NOTIFICATIONS_REFERENCE_NOW = "2026-12-25T10:00:00.000Z";

export const MOCK_NOTIFICATIONS: readonly NotificationRecord[] = [
  {
    id: "ntf-001",
    employeeId: "emp-current",
    type: "lead_warning",
    title: "Peringatan Batas Respon Approval",
    message:
      "Pengajuan REQ/2026/0003 (Izin Urusan Keluarga) hampir melewati batas waktu respon Atasan. Segera tindak lanjuti sebelum eskalasi ke HR.",
    targetUrl: "/approvals",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-25T09:42:00.000Z",
  },
  {
    id: "ntf-002",
    employeeId: "emp-current",
    type: "escalated_to_hr",
    title: "Pengajuan Tembus Otomatis ke HR",
    message:
      "Pengajuan REQ/2026/0004 (Koreksi Absen - Budi Santoso) melewati SLA respon Lead dan otomatis dieskalasi ke antrean HR.",
    targetUrl: "/approvals",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-25T08:15:00.000Z",
  },
  {
    id: "ntf-003",
    employeeId: "emp-current",
    type: "loan_overdue",
    title: "Pinjaman Aset Terlambat (+4 Hari)",
    message:
      "PINJ/2026/0002 (Barcode Scanner Zebra DS2278 - AST-IT-001) melewati jatuh tempo 21 Des 2026. Estimasi denda berjalan Rp 100.000.",
    targetUrl: "/assets",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-25T07:00:00.000Z",
  },
  {
    id: "ntf-004",
    employeeId: "emp-current",
    type: "ticket_reply",
    title: "Balasan Baru pada Tiket TKT/2026/0001",
    message:
      "Tim IT memperbarui progres perbaikan titik akses Wi-Fi Gudang B menjadi Sedang Dikerjakan (target SLA 25 Des 2026).",
    targetUrl: "/tickets",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-25T06:20:00.000Z",
  },
  {
    id: "ntf-005",
    employeeId: "emp-current",
    type: "approval_waiting",
    title: "Pengajuan Lembur Menunggu Persetujuan",
    message:
      "REQ/2026/0002 (Lembur / SPL stok opname akhir tahun) telah masuk ke antrean tahap 1 Atasan.",
    targetUrl: "/approvals",
    isRead: true,
    readAt: "2026-12-24T11:10:00.000Z",
    createdAt: "2026-12-24T09:30:00.000Z",
  },
  {
    id: "ntf-006",
    employeeId: "emp-current",
    type: "request_approved",
    title: "Cuti Tahunan Disetujui Final",
    message:
      "Pengajuan REQ/2026/0001 telah disetujui penuh oleh Atasan dan HR. Kuota cuti tahunan Anda sudah diperbarui.",
    targetUrl: "/requests",
    isRead: true,
    readAt: "2026-12-23T14:05:00.000Z",
    createdAt: "2026-12-23T10:00:00.000Z",
  },
];
