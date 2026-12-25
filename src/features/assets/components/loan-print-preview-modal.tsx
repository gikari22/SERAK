"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer } from "@phosphor-icons/react/ssr";
import { formatDateWib, formatRupiah } from "@/shared/lib/format";
import { Button, Modal } from "@/shared/ui";
import {
  calculateLoanFinePreview,
  MOCK_ASSET_POLICY,
  MOCK_REFERENCE_DATE,
} from "@/features/assets/mock-data";
import type {
  AssetCategoryRecord,
  AssetLoanRecord,
} from "@/features/assets/types";

export interface LoanPrintPreviewModalProps {
  open: boolean;
  onClose: () => void;
  loan: AssetLoanRecord | null;
  category: AssetCategoryRecord | null;
}

function LoanDocumentSheet({
  loan,
  category,
}: {
  loan: AssetLoanRecord;
  category: AssetCategoryRecord | null;
}) {
  const isReturned = loan.status === "dikembalikan";
  const preview = calculateLoanFinePreview({
    dateDue: loan.dateDue,
    comparisonDate: loan.dateReturn ?? MOCK_REFERENCE_DATE,
    policy: MOCK_ASSET_POLICY,
    category,
  });

  const displayDailyFine =
    loan.dailyFineSnapshot ?? preview.effectiveDailyFine;
  const displayLateDays = loan.lateDaysSnapshot ?? preview.lateDays;
  const displayFineTotal = loan.fineAmountSnapshot ?? preview.fineAmount;

  return (
    <div className="bg-white p-6 text-black sm:p-8">
      {/* Kop Surat */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-black pb-4">
        <div>
          <p className="font-heading text-xl font-bold tracking-[0.18em] text-black">
            SERAK
          </p>
          <p className="mt-0.5 text-xs font-medium text-neutral-800">
            Sistem E-Report All Karyawan — Divisi General Affairs & HR
          </p>
          <p className="mt-1 text-sm font-bold uppercase tracking-wide text-black">
            Bukti Peminjaman & Pengembalian Aset
          </p>
        </div>
        <div className="border border-black px-3 py-2 text-left sm:text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-700">
            Nomor Dokumen
          </p>
          <p className="font-mono text-sm font-bold tabular-nums text-black">
            {loan.loanNo}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-neutral-700">
            Status: {loan.status.toUpperCase()}
          </p>
        </div>
      </div>

      {/* Info Peminjam */}
      <div className="mt-5 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
        <div className="space-y-1.5 border border-black p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-700">
            Data Peminjam
          </p>
          <p>
            <span className="text-neutral-700">Nama:</span>{" "}
            <strong className="text-black">{loan.borrowerName}</strong>
          </p>
          <p>
            <span className="text-neutral-700">NIK:</span>{" "}
            <strong className="font-mono tabular-nums text-black">
              {loan.borrowerNik}
            </strong>
          </p>
          <p>
            <span className="text-neutral-700">Departemen:</span>{" "}
            <span className="text-black">{loan.borrowerDepartment}</span>
          </p>
        </div>

        <div className="space-y-1.5 border border-black p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-700">
            Jadwal Peminjaman
          </p>
          <p>
            <span className="text-neutral-700">Tanggal Pinjam:</span>{" "}
            <strong className="font-mono tabular-nums text-black">
              {formatDateWib(loan.dateBorrow)}
            </strong>
          </p>
          <p>
            <span className="text-neutral-700">Jatuh Tempo:</span>{" "}
            <strong className="font-mono tabular-nums text-black">
              {formatDateWib(loan.dateDue)}
            </strong>
          </p>
          <p>
            <span className="text-neutral-700">Tanggal Kembali:</span>{" "}
            <strong className="font-mono tabular-nums text-black">
              {loan.dateReturn ? formatDateWib(loan.dateReturn) : "Belum kembali"}
            </strong>
          </p>
        </div>
      </div>

      {/* Tabel Detail Aset */}
      <div className="mt-5 overflow-x-auto">
        <table className="w-full border-collapse border border-black text-xs">
          <thead>
            <tr className="bg-neutral-100 text-left">
              <th className="border border-black px-3 py-2 font-bold uppercase">
                Kode Aset ERP
              </th>
              <th className="border border-black px-3 py-2 font-bold uppercase">
                Nama Aset
              </th>
              <th className="border border-black px-3 py-2 font-bold uppercase">
                Kategori
              </th>
              <th className="border border-black px-3 py-2 text-right font-bold uppercase">
                Tarif Denda / Hari
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-black px-3 py-2.5 font-mono font-semibold tabular-nums">
                {loan.assetCode}
              </td>
              <td className="border border-black px-3 py-2.5 font-semibold">
                {loan.assetName}
              </td>
              <td className="border border-black px-3 py-2.5">
                {loan.categoryName}
              </td>
              <td className="border border-black px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                {formatRupiah(displayDailyFine)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Keperluan & Ketentuan Denda */}
      <div className="mt-4 space-y-2 border border-black p-3 text-xs">
        <p>
          <strong>Keperluan / Catatan:</strong>{" "}
          {loan.notes ?? "Penggunaan operasional kantor/gudang."}
        </p>
        <p className="border-t border-neutral-400 pt-2 leading-relaxed text-neutral-800">
          <strong>Ketentuan Keterlambatan & Denda:</strong> Peminjam wajib
          mengembalikan aset tepat waktu dalam kondisi baik dan lengkap. Keterlambatan
          pengembalian setelah grace period (
          <span className="font-mono tabular-nums">
            {preview.gracePeriodDays} hari
          </span>
          ) dikenakan denda sesuai kebijakan aktif Admin sebesar{" "}
          <span className="font-mono font-semibold tabular-nums">
            {formatRupiah(displayDailyFine)}/hari
          </span>
          .{" "}
          {isReturned ? (
            <>
              Snapshot final: keterlambatan{" "}
              <strong className="font-mono tabular-nums">
                {displayLateDays} hari
              </strong>
              , total denda terkunci{" "}
              <strong className="font-mono tabular-nums">
                {formatRupiah(displayFineTotal)}
              </strong>
              .
            </>
          ) : (
            <>
              Estimasi denda berjalan saat dicetak:{" "}
              <strong className="font-mono tabular-nums">
                {formatRupiah(displayFineTotal)}
              </strong>{" "}
              (
              <span className="font-mono tabular-nums">
                +{displayLateDays} hari
              </span>
              ).
            </>
          )}
        </p>
      </div>

      {/* Kolom Tanda Tangan Basah */}
      <div className="mt-8 grid grid-cols-2 gap-8 text-center text-xs">
        <div>
          <p className="font-semibold">Peminjam,</p>
          <div className="h-20 border-b border-black" />
          <p className="mt-1.5 font-semibold">{loan.borrowerName}</p>
          <p className="font-mono text-[11px] tabular-nums text-neutral-700">
            NIK: {loan.borrowerNik}
          </p>
        </div>
        <div>
          <p className="font-semibold">Petugas GA / HR,</p>
          <div className="h-20 border-b border-black" />
          <p className="mt-1.5 font-semibold">
            {loan.confirmedByName ?? "______________________"}
          </p>
          <p className="text-[11px] text-neutral-700">
            Verifikasi Serah Terima
          </p>
        </div>
      </div>
    </div>
  );
}

export function LoanPrintPreviewModal({
  open,
  onClose,
  loan,
  category,
}: LoanPrintPreviewModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!loan) {
    return null;
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={`Preview Cetak Bukti PDF A4 (${loan.loanNo})`}
        description="Siap dicetak pada printer kantor/gudang A4 hitam-putih maupun berwarna."
        maxWidthClass="max-w-3xl"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Tutup
            </Button>
            <Button onClick={() => window.print()}>
              <Printer size={18} weight="regular" aria-hidden="true" />
              <span>Cetak Dokumen A4</span>
            </Button>
          </>
        }
      >
        <div className="overflow-hidden rounded-md border border-slate-300 bg-white">
          <LoanDocumentSheet loan={loan} category={category} />
        </div>
      </Modal>

      {open && mounted
        ? createPortal(
            <div id="serak-print-root" className="hidden print:block">
              <LoanDocumentSheet loan={loan} category={category} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
