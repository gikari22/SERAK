"use client";

import { useState, type FormEvent } from "react";
import { Warning, Wrench } from "@phosphor-icons/react/ssr";
import { formatDateWib, formatRupiah } from "@/shared/lib/format";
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
  calculateLoanFinePreview,
  MOCK_ASSET_POLICY,
  MOCK_REFERENCE_DATE,
} from "@/features/assets/mock-data";
import type {
  AssetCategoryRecord,
  AssetLoanRecord,
} from "@/features/assets/types";

export interface ReturnAssetModalProps {
  open: boolean;
  onClose: () => void;
  loan: AssetLoanRecord | null;
  category: AssetCategoryRecord | null;
  onConfirmReturn: (payload: {
    loanId: string;
    dateReturn: string;
    dailyFineSnapshot: number;
    lateDaysSnapshot: number;
    fineAmountSnapshot: number;
    markDamaged: boolean;
    conditionNote: string;
    notes: string;
  }) => void;
}

export function ReturnAssetModal({
  open,
  onClose,
  loan,
  category,
  onConfirmReturn,
}: ReturnAssetModalProps) {
  const [dateReturn, setDateReturn] = useState(MOCK_REFERENCE_DATE);
  const [markDamaged, setMarkDamaged] = useState(false);
  const [conditionNote, setConditionNote] = useState("");
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  if (!loan) {
    return null;
  }

  const finePreview = calculateLoanFinePreview({
    dateDue: loan.dateDue,
    comparisonDate: dateReturn || MOCK_REFERENCE_DATE,
    policy: MOCK_ASSET_POLICY,
    category,
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!loan) {
      return;
    }

    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: ErrorSummaryItem[] = [];

    if (!dateReturn) {
      nextFieldErrors.dateReturn = "Tanggal pengembalian wajib diisi.";
      nextSummary.push({
        fieldId: "return-date",
        message: "Tanggal pengembalian wajib diisi.",
      });
    } else if (dateReturn < loan.dateBorrow) {
      const msg =
        "Tanggal kembali tidak boleh lebih awal dari tanggal pinjam.";
      nextFieldErrors.dateReturn = msg;
      nextSummary.push({ fieldId: "return-date", message: msg });
    }

    if (markDamaged && conditionNote.trim().length < 5) {
      const msg =
        "Catatan kerusakan wajib diisi minimal 5 karakter saat menandai aset rusak.";
      nextFieldErrors.conditionNote = msg;
      nextSummary.push({ fieldId: "return-condition-note", message: msg });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);

    if (nextSummary.length > 0) {
      return;
    }

    // TODO: connect to Server Action
    onConfirmReturn({
      loanId: loan.id,
      dateReturn,
      dailyFineSnapshot: finePreview.effectiveDailyFine,
      lateDaysSnapshot: finePreview.lateDays,
      fineAmountSnapshot: finePreview.fineAmount,
      markDamaged,
      conditionNote: conditionNote.trim(),
      notes: notes.trim(),
    });
    setMarkDamaged(false);
    setConditionNote("");
    setNotes("");
    setFieldErrors({});
    setSummaryErrors([]);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Kembalikan Aset (${loan.loanNo})`}
      description="Nominal denda dikunci sebagai snapshot permanen saat pengembalian disimpan."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} />

        {/* Info Transaksi */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold text-teal-700">
              {loan.assetCode}
            </span>
            <span className="font-mono text-xs text-slate-600">
              Pinjam: {formatDateWib(loan.dateBorrow)}
            </span>
          </div>
          <p className="mt-1 font-semibold text-slate-900">{loan.assetName}</p>
          <p className="mt-0.5 text-xs text-slate-600">
            Peminjam: {loan.borrowerName} (
            <span className="font-mono">{loan.borrowerNik}</span>) ·{" "}
            {loan.borrowerDepartment}
          </p>
        </div>

        <FormField
          id="return-date"
          label="Tanggal Pengembalian Aktual"
          required
          error={fieldErrors.dateReturn}
        >
          <Input
            id="return-date"
            type="date"
            min={loan.dateBorrow}
            value={dateReturn}
            hasError={Boolean(fieldErrors.dateReturn)}
            onChange={(e) => setDateReturn(e.target.value)}
            required
          />
        </FormField>

        {/* Preview Denda Dinamis */}
        <div
          className={[
            "rounded-lg border border-l-[3px] p-4",
            finePreview.fineAmount > 0
              ? "border-red-300 border-l-red-600 bg-red-50"
              : "border-emerald-300 border-l-emerald-700 bg-emerald-50",
          ].join(" ")}
        >
          <div className="flex items-center gap-2">
            {finePreview.fineAmount > 0 ? (
              <Warning
                size={18}
                weight="regular"
                aria-hidden="true"
                className="shrink-0 text-red-700"
              />
            ) : null}
            <p className="label-micro text-slate-800">
              Preview Perhitungan Denda (Snapshot Final)
            </p>
          </div>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-700">Jatuh Tempo</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-900">
                {formatDateWib(loan.dateDue)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-700">Keterlambatan Kotor</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-900">
                +{finePreview.rawOverdueDays} hari
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-700">Grace Period Kategori</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-900">
                {finePreview.gracePeriodDays} hari
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-700">Hari Denda Efektif</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900">
                {finePreview.lateDays} hari
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-700">Tarif Denda Berlaku</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-900">
                {finePreview.fineEnabled
                  ? `${formatRupiah(finePreview.effectiveDailyFine)}/hari`
                  : "Nonaktif"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-300 pt-2">
              <dt className="font-semibold text-slate-900">
                Total Denda Final
              </dt>
              <dd
                className={[
                  "font-mono text-lg font-bold tabular-nums",
                  finePreview.fineAmount > 0
                    ? "text-red-700"
                    : "text-emerald-800",
                ].join(" ")}
              >
                {formatRupiah(finePreview.fineAmount)}
              </dd>
            </div>
          </dl>
        </div>

        {/* Opsi Tandai Rusak */}
        <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-slate-300 bg-white p-3.5 transition-colors hover:bg-rose-50/40">
          <input
            type="checkbox"
            checked={markDamaged}
            onChange={(e) => setMarkDamaged(e.target.checked)}
            className="mt-1 h-5 w-5 shrink-0 accent-rose-700"
          />
          <span className="min-w-0 text-sm">
            <span className="flex items-center gap-1.5 font-semibold text-rose-900">
              <Wrench size={16} weight="regular" aria-hidden="true" />
              <span>Tandai aset sebagai Rusak</span>
            </span>
            <span className="mt-0.5 block text-xs text-slate-600">
              Status katalog aset akan berubah ke <strong>Aset Rusak</strong>{" "}
              sehingga tidak bisa dipinjam kembali sampai diperbaiki.
            </span>
          </span>
        </label>

        {markDamaged ? (
          <FormField
            id="return-condition-note"
            label="Deskripsi Kerusakan Aset"
            required
            error={fieldErrors.conditionNote}
          >
            <Textarea
              id="return-condition-note"
              value={conditionNote}
              hasError={Boolean(fieldErrors.conditionNote)}
              onChange={(e) => setConditionNote(e.target.value)}
              placeholder="Contoh: Layar retak di sudut kanan atas atau kabel daya putus"
              rows={2}
              required
            />
          </FormField>
        ) : null}

        <FormField
          id="return-notes"
          label="Catatan Pengembalian (opsional)"
        >
          <Textarea
            id="return-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan kondisi kelengkapan unit saat diterima..."
            rows={2}
          />
        </FormField>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            variant={markDamaged ? "danger" : "primary"}
          >
            Konfirmasi Pengembalian
          </Button>
        </div>
      </form>
    </Modal>
  );
}
