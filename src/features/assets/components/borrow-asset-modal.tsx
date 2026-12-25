"use client";

import { useState, type FormEvent } from "react";
import { CalendarBlank, Info } from "@phosphor-icons/react/ssr";
import { formatRupiah } from "@/shared/lib/format";
import {
  Button,
  ErrorSummary,
  FormField,
  Input,
  Modal,
  Textarea,
  type ErrorSummaryItem,
} from "@/shared/ui";
import {
  diffDaysBetweenDates,
  MOCK_ASSET_POLICY,
  MOCK_REFERENCE_DATE,
} from "@/features/assets/mock-data";
import type {
  AssetCatalogItem,
  AssetCategoryRecord,
} from "@/features/assets/types";

export interface BorrowAssetModalProps {
  open: boolean;
  onClose: () => void;
  asset: AssetCatalogItem | null;
  category: AssetCategoryRecord | null;
  onSubmitBorrow: (payload: {
    assetId: string;
    dateBorrow: string;
    dateDue: string;
    notes: string;
  }) => void;
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + days));
  return dt.toISOString().slice(0, 10);
}

export function BorrowAssetModal({
  open,
  onClose,
  asset,
  category,
  onSubmitBorrow,
}: BorrowAssetModalProps) {
  const maxLoanDays =
    category?.maxLoanDaysOverride ?? MOCK_ASSET_POLICY.maxLoanDays;
  const effectiveDailyFine =
    category?.dailyFineOverride ?? MOCK_ASSET_POLICY.defaultDailyFine;
  const graceDays =
    category?.gracePeriodDaysOverride ?? MOCK_ASSET_POLICY.gracePeriodDays;

  const [dateBorrow, setDateBorrow] = useState(MOCK_REFERENCE_DATE);
  const [dateDue, setDateDue] = useState(
    addDaysIso(MOCK_REFERENCE_DATE, Math.min(3, maxLoanDays)),
  );
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  if (!asset) {
    return null;
  }

  const loanDurationDays =
    dateBorrow && dateDue ? diffDaysBetweenDates(dateBorrow, dateDue) : 0;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!asset) {
      return;
    }

    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: ErrorSummaryItem[] = [];

    if (!dateBorrow) {
      nextFieldErrors.dateBorrow = "Tanggal pinjam wajib diisi.";
      nextSummary.push({
        fieldId: "borrow-date",
        message: "Tanggal pinjam wajib diisi.",
      });
    }

    if (!dateDue) {
      nextFieldErrors.dateDue = "Tanggal jatuh tempo wajib diisi.";
      nextSummary.push({
        fieldId: "borrow-due",
        message: "Tanggal jatuh tempo wajib diisi.",
      });
    } else if (dateBorrow && dateDue < dateBorrow) {
      nextFieldErrors.dateDue =
        "Tanggal jatuh tempo tidak boleh lebih awal dari tanggal pinjam.";
      nextSummary.push({
        fieldId: "borrow-due",
        message: "Tanggal jatuh tempo harus sama atau setelah tanggal pinjam.",
      });
    } else if (loanDurationDays > maxLoanDays) {
      const msg = `Durasi pinjam maksimal ${maxLoanDays} hari untuk kategori ini.`;
      nextFieldErrors.dateDue = msg;
      nextSummary.push({ fieldId: "borrow-due", message: msg });
    }

    if (notes.trim().length < 5) {
      const msg = "Keperluan operasional wajib diisi minimal 5 karakter.";
      nextFieldErrors.notes = msg;
      nextSummary.push({ fieldId: "borrow-notes", message: msg });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);

    if (nextSummary.length > 0) {
      return;
    }

    // TODO: connect to Server Action
    onSubmitBorrow({
      assetId: asset.id,
      dateBorrow,
      dateDue,
      notes: notes.trim(),
    });
    setNotes("");
    setFieldErrors({});
    setSummaryErrors([]);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ajukan Pinjam Aset"
      description="Transaksi dilindungi mekanisme anti double-borrow saat konfirmasi GA/HR."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} />

        {/* Asset Summary */}
        <div className="rounded-lg border border-l-[3px] border-slate-200 border-l-teal-700 bg-slate-50 p-3.5">
          <p className="font-mono text-xs font-semibold text-teal-700">
            {asset.code}
          </p>
          <p className="mt-0.5 text-base font-semibold text-slate-900">
            {asset.name}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">{asset.categoryName}</p>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-200 pt-2 text-xs text-slate-700">
            <span>
              Maks. pinjam:{" "}
              <strong className="font-mono tabular-nums">
                {maxLoanDays} hari
              </strong>
            </span>
            <span>
              Tarif denda:{" "}
              <strong className="font-mono tabular-nums">
                {formatRupiah(effectiveDailyFine)}/hari
              </strong>
            </span>
            {graceDays > 0 ? (
              <span>
                Grace period:{" "}
                <strong className="font-mono tabular-nums">
                  {graceDays} hari
                </strong>
              </span>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="borrow-date"
            label="Tanggal Pinjam"
            required
            error={fieldErrors.dateBorrow}
          >
            <Input
              id="borrow-date"
              type="date"
              value={dateBorrow}
              hasError={Boolean(fieldErrors.dateBorrow)}
              onChange={(e) => setDateBorrow(e.target.value)}
              required
            />
          </FormField>

          <FormField
            id="borrow-due"
            label="Tanggal Kembali (Jatuh Tempo)"
            required
            error={fieldErrors.dateDue}
          >
            <Input
              id="borrow-due"
              type="date"
              value={dateDue}
              min={dateBorrow}
              hasError={Boolean(fieldErrors.dateDue)}
              onChange={(e) => setDateDue(e.target.value)}
              required
            />
          </FormField>
        </div>

        <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
          <CalendarBlank
            size={16}
            weight="regular"
            aria-hidden="true"
            className="shrink-0 text-teal-700"
          />
          <span>
            Durasi peminjaman:{" "}
            <strong className="font-mono tabular-nums text-slate-900">
              {Math.max(0, loanDurationDays)} hari
            </strong>{" "}
            (batas kebijakan{" "}
            <span className="font-mono tabular-nums">{maxLoanDays} hari</span>).
          </span>
        </div>

        <FormField
          id="borrow-notes"
          label="Keperluan Peminjaman"
          hint="Jelaskan lokasi kerja atau tujuan operasional penggunaan aset."
          required
          error={fieldErrors.notes}
        >
          <Textarea
            id="borrow-notes"
            value={notes}
            hasError={Boolean(fieldErrors.notes)}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Stok opname bulanan Gudang B shift pagi"
            rows={3}
            required
          />
        </FormField>

        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <Info
            size={16}
            weight="regular"
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          <span>
            Pengajuan akan diteruskan sebagai draf hingga petugas GA/HR
            mengonfirmasi serah terima fisik dan menerbitkan nomor{" "}
            <span className="font-mono font-semibold">PINJ/YYYY/XXXX</span>.
          </span>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit">Kirim Pengajuan Pinjam</Button>
        </div>
      </form>
    </Modal>
  );
}
