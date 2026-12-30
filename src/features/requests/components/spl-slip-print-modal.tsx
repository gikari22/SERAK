"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer } from "@phosphor-icons/react/ssr";
import { CONTRACT_TYPE_LABELS } from "@/shared/constants/defaults";
import { formatDateWib, formatRupiah } from "@/shared/lib/format";
import type { PayrollCutoffPeriod } from "@/shared/lib/hr-rules";
import { Button, Modal } from "@/shared/ui";
import type {
  HrRequestItem,
  OvertimePayload,
  RequestActorProfile,
} from "@/features/requests/types";

export interface SplSlipRow {
  request: HrRequestItem;
  payload: OvertimePayload;
  hourlyRate: number;
  estimatedPay: number;
}

export interface SplSlipPrintModalProps {
  open: boolean;
  onClose: () => void;
  actorProfile: RequestActorProfile;
  period: PayrollCutoffPeriod;
  rows: SplSlipRow[];
  approvedHours: number;
  pendingHours: number;
  approvedPay: number;
  pendingPay: number;
  defaultHourlyRate: number;
}

const SPL_STATUS_TEXT: Record<string, string> = {
  draft: "Draf",
  waiting_lead: "Menunggu Atasan",
  pending_hr: "Menunggu HR",
  approved: "Disetujui",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
};

function SplDocumentSheet({
  actorProfile,
  period,
  rows,
  approvedHours,
  pendingHours,
  approvedPay,
  pendingPay,
  defaultHourlyRate,
}: Omit<SplSlipPrintModalProps, "open" | "onClose">) {
  const totalCountedHours = approvedHours + pendingHours;
  const totalCountedPay = approvedPay + pendingPay;

  return (
    <div className="bg-white p-6 text-black sm:p-8">
      {/* Kop Perusahaan */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-black pb-4">
        <div>
          <p className="font-heading text-xl font-bold tracking-[0.18em] text-black">
            SERAK
          </p>
          <p className="mt-0.5 text-xs font-medium text-neutral-800">
            Sistem E-Report All Karyawan — Human Resources & General Affairs
          </p>
          <p className="mt-1 text-sm font-bold uppercase tracking-wide text-black">
            Slip Rekap Surat Perintah Lembur (SPL)
          </p>
        </div>
        <div className="border border-black px-3 py-2 text-left sm:text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-700">
            Periode Tutup Buku
          </p>
          <p className="font-heading text-sm font-bold text-black">
            {period.label}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-neutral-700">
            {formatDateWib(period.startDate)} – {formatDateWib(period.endDate)}
          </p>
        </div>
      </div>

      {/* Identitas Karyawan & Ringkasan Periode */}
      <div className="mt-5 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
        <div className="space-y-1.5 border border-black p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-700">
            Identitas Karyawan
          </p>
          <p>
            <span className="text-neutral-700">Nama:</span>{" "}
            <strong className="text-black">{actorProfile.fullName}</strong>
          </p>
          <p>
            <span className="text-neutral-700">NIK:</span>{" "}
            <strong className="font-mono tabular-nums text-black">
              {actorProfile.nik}
            </strong>
          </p>
          <p>
            <span className="text-neutral-700">Divisi:</span>{" "}
            <span className="text-black">{actorProfile.departmentName}</span>
          </p>
          <p>
            <span className="text-neutral-700">Jenis Kontrak:</span>{" "}
            <strong className="text-black">
              {CONTRACT_TYPE_LABELS[actorProfile.contractType]}
            </strong>
          </p>
        </div>

        <div className="space-y-1.5 border border-black p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-700">
            Ringkasan Cut-off & Tarif
          </p>
          <p>
            <span className="text-neutral-700">Cut-off Bulanan:</span>{" "}
            <strong className="font-mono tabular-nums text-black">
              Tgl {period.cutoffDay}
            </strong>
          </p>
          <p>
            <span className="text-neutral-700">Rentang Tanggal:</span>{" "}
            <strong className="font-mono tabular-nums text-black">
              {period.startDate} s.d. {period.endDate}
            </strong>
          </p>
          <p>
            <span className="text-neutral-700">Tarif Kebijakan Kontrak:</span>{" "}
            <strong className="font-mono tabular-nums text-black">
              {formatRupiah(defaultHourlyRate)}/jam
            </strong>
          </p>
          <p>
            <span className="text-neutral-700">Jumlah Pengajuan SPL:</span>{" "}
            <strong className="font-mono tabular-nums text-black">
              {rows.length} dokumen
            </strong>
          </p>
        </div>
      </div>

      {/* Tabel Rincian SPL */}
      <div className="mt-5 overflow-x-auto">
        <table className="w-full border-collapse border border-black text-xs">
          <thead>
            <tr className="bg-neutral-100 text-left">
              <th className="border border-black px-2.5 py-2 font-bold uppercase">
                No. SPL
              </th>
              <th className="border border-black px-2.5 py-2 font-bold uppercase">
                Tanggal & Jam
              </th>
              <th className="border border-black px-2.5 py-2 font-bold uppercase">
                Uraian Pekerjaan
              </th>
              <th className="border border-black px-2.5 py-2 font-bold uppercase">
                Status
              </th>
              <th className="border border-black px-2.5 py-2 text-right font-bold uppercase">
                Jam
              </th>
              <th className="border border-black px-2.5 py-2 text-right font-bold uppercase">
                Tarif / Jam
              </th>
              <th className="border border-black px-2.5 py-2 text-right font-bold uppercase">
                Estimasi
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="border border-black px-3 py-4 text-center text-neutral-600"
                >
                  Tidak ada pengajuan SPL pada periode {period.label}.
                </td>
              </tr>
            ) : (
              rows.map(({ request, payload, hourlyRate, estimatedPay }) => {
                const isExcluded =
                  request.status === "rejected" ||
                  request.status === "cancelled" ||
                  request.status === "draft";
                return (
                  <tr
                    key={request.id}
                    className={isExcluded ? "text-neutral-500 line-through" : ""}
                  >
                    <td className="border border-black px-2.5 py-2 font-mono font-semibold tabular-nums">
                      {request.requestNo}
                    </td>
                    <td className="border border-black px-2.5 py-2 font-mono tabular-nums">
                      <div>{formatDateWib(payload.date)}</div>
                      <div className="text-[11px] text-neutral-700">
                        {payload.startTime}–{payload.endTime}
                      </div>
                    </td>
                    <td className="border border-black px-2.5 py-2">
                      <span className="font-semibold">
                        [{payload.mode === "rencana" ? "Rencana" : "Aktual"}]
                      </span>{" "}
                      {payload.workDescription}
                    </td>
                    <td className="border border-black px-2.5 py-2 whitespace-nowrap font-semibold">
                      {SPL_STATUS_TEXT[request.status] ?? request.status}
                    </td>
                    <td className="border border-black px-2.5 py-2 text-right font-mono tabular-nums">
                      {payload.durationHours}
                    </td>
                    <td className="border border-black px-2.5 py-2 text-right font-mono tabular-nums">
                      {formatRupiah(hourlyRate)}
                    </td>
                    <td className="border border-black px-2.5 py-2 text-right font-mono font-semibold tabular-nums">
                      {isExcluded ? "-" : formatRupiah(estimatedPay)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr className="bg-neutral-50">
              <td
                colSpan={4}
                className="border border-black px-2.5 py-2 font-semibold"
              >
                Total Disetujui Final
              </td>
              <td className="border border-black px-2.5 py-2 text-right font-mono font-bold tabular-nums">
                {approvedHours} jam
              </td>
              <td className="border border-black px-2.5 py-2" />
              <td className="border border-black px-2.5 py-2 text-right font-mono font-bold tabular-nums">
                {formatRupiah(approvedPay)}
              </td>
            </tr>
            <tr className="bg-neutral-50">
              <td
                colSpan={4}
                className="border border-black px-2.5 py-2 font-semibold"
              >
                Total Menunggu Approval (L1 / L2)
              </td>
              <td className="border border-black px-2.5 py-2 text-right font-mono font-semibold tabular-nums">
                {pendingHours} jam
              </td>
              <td className="border border-black px-2.5 py-2" />
              <td className="border border-black px-2.5 py-2 text-right font-mono font-semibold tabular-nums">
                {formatRupiah(pendingPay)}
              </td>
            </tr>
            <tr className="bg-neutral-100">
              <td
                colSpan={4}
                className="border border-black px-2.5 py-2 font-bold uppercase"
              >
                Total Estimasi Periode (Disetujui + Menunggu)
              </td>
              <td className="border border-black px-2.5 py-2 text-right font-mono font-bold tabular-nums">
                {totalCountedHours} jam
              </td>
              <td className="border border-black px-2.5 py-2" />
              <td className="border border-black px-2.5 py-2 text-right font-mono font-bold tabular-nums">
                {formatRupiah(totalCountedPay)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Catatan Kaki Resmi */}
      <p className="mt-3 border border-black bg-neutral-50 px-3 py-2 text-[11px] italic leading-relaxed text-neutral-800">
        Estimasi berdasarkan tarif kebijakan internal; nilai final mengikuti
        perhitungan payroll / PP No. 35/2021.
      </p>

      {/* Kolom Tanda Tangan */}
      <div className="mt-8 grid grid-cols-2 gap-8 text-center text-xs">
        <div>
          <p className="font-semibold">Karyawan,</p>
          <div className="h-20 border-b border-black" />
          <p className="mt-1.5 font-semibold">{actorProfile.fullName}</p>
          <p className="font-mono text-[11px] tabular-nums text-neutral-700">
            NIK: {actorProfile.nik}
          </p>
        </div>
        <div>
          <p className="font-semibold">Verifikasi HR / Payroll,</p>
          <div className="h-20 border-b border-black" />
          <p className="mt-1.5 font-semibold">______________________</p>
          <p className="text-[11px] text-neutral-700">
            Divisi Human Resources & GA
          </p>
        </div>
      </div>
    </div>
  );
}

export function SplSlipPrintModal(props: SplSlipPrintModalProps) {
  const { open, onClose, period } = props;
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={`Preview Slip SPL A4 (${period.label})`}
        description="Siap dicetak atau disimpan sebagai PDF A4 melalui dialog cetak browser."
        maxWidthClass="max-w-4xl"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Tutup
            </Button>
            <Button onClick={() => window.print()}>
              <Printer size={18} weight="regular" aria-hidden="true" />
              <span>Cetak / Simpan PDF</span>
            </Button>
          </>
        }
      >
        <div className="overflow-hidden rounded-md border border-slate-300 bg-white">
          <SplDocumentSheet {...props} />
        </div>
      </Modal>

      {open && mounted
        ? createPortal(
            <div id="serak-print-root" className="hidden print:block">
              <SplDocumentSheet {...props} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
