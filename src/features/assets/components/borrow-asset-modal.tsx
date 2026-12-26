"use client";

import { useEffect, useMemo, useState } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react/ssr";
import type { AssetLoanPolicySetting } from "@/shared/constants/defaults";
import { formatRupiah } from "@/shared/lib/format";
import { Button, Input, Modal } from "@/shared/ui";
import type {
  AssetCatalogItem,
  AssetCategoryRecord,
} from "@/features/assets/types";

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function BorrowAssetModal({
  open,
  onClose,
  asset,
  availableAssets,
  categories,
  globalPolicy,
  todayIso,
  onSubmitBorrow,
}: {
  open: boolean;
  onClose: () => void;
  asset: AssetCatalogItem | null;
  availableAssets: AssetCatalogItem[];
  categories: AssetCategoryRecord[];
  globalPolicy: AssetLoanPolicySetting;
  todayIso: string;
  onSubmitBorrow: (payload: {
    assetId: string;
    dateBorrow: string;
    dateDue: string;
    notes: string;
  }) => Promise<void> | void;
}) {
  const [assetQuery, setAssetQuery] = useState("");
  const [selectedAssetId, setSelectedAssetId] = useState<string>("");
  const [dateBorrow, setDateBorrow] = useState(todayIso);
  const [dateDue, setDateDue] = useState(() => addDaysIso(todayIso, 3));
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAssetQuery("");
    setSelectedAssetId(asset?.id ?? "");
    setDateBorrow(todayIso);
    setDateDue(addDaysIso(todayIso, 3));
    setNotes("");
    setFormError(null);
  }, [open, asset, todayIso]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const selectedAsset = useMemo(() => {
    if (asset && selectedAssetId === asset.id) return asset;
    return availableAssets.find((a) => a.id === selectedAssetId) ?? null;
  }, [asset, availableAssets, selectedAssetId]);

  const filteredAvailable = useMemo(() => {
    const q = assetQuery.trim().toLowerCase();
    if (!q) return availableAssets;
    return availableAssets.filter((item) =>
      `${item.code} ${item.name} ${item.categoryName}`
        .toLowerCase()
        .includes(q),
    );
  }, [availableAssets, assetQuery]);

  const selectedCategory = selectedAsset
    ? (categoryMap.get(selectedAsset.categoryId) ?? null)
    : null;
  const maxLoanDays =
    selectedCategory?.maxLoanDaysOverride ?? globalPolicy.maxLoanDays;
  const dailyFine = globalPolicy.fineEnabled
    ? (selectedCategory?.dailyFineOverride ?? globalPolicy.defaultDailyFine)
    : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!selectedAsset) {
      setFormError("Pilih aset yang ingin dipinjam terlebih dahulu.");
      return;
    }
    if (dateDue < dateBorrow) {
      setFormError("Tanggal jatuh tempo tidak boleh sebelum tanggal pinjam.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitBorrow({
        assetId: selectedAsset.id,
        dateBorrow,
        dateDue,
        notes: notes.trim(),
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Ajukan Peminjaman Aset">
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError ? (
          <div
            role="alert"
            className="rounded-md border border-l-[3px] border-red-300 border-l-red-700 bg-red-50 px-3 py-2 text-sm text-red-900"
          >
            {formError}
          </div>
        ) : null}

        {/* Pencarian & Pilih Aset */}
        {!asset ? (
          <div className="space-y-2">
            <label
              htmlFor="borrow-asset-search"
              className="block text-sm font-medium text-slate-800"
            >
              Cari & Pilih Aset Tersedia *
            </label>
            <div className="relative">
              <MagnifyingGlass
                size={16}
                weight="regular"
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="borrow-asset-search"
                value={assetQuery}
                onChange={(e) => setAssetQuery(e.target.value)}
                placeholder="Ketik kode ERP, nama aset, atau kategori..."
                className="pl-9"
              />
            </div>

            <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-2">
              {filteredAvailable.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  Tidak ada aset tersedia yang cocok.
                </p>
              ) : (
                filteredAvailable.map((item) => {
                  const isSelected = item.id === selectedAssetId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedAssetId(item.id)}
                      className={[
                        "flex w-full cursor-pointer items-center justify-between rounded-md border px-3 py-2 text-left text-sm transition-colors",
                        isSelected
                          ? "border-teal-700 bg-teal-50 text-teal-950"
                          : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50",
                      ].join(" ")}
                    >
                      <div>
                        <p className="font-semibold">{item.name}</p>
                        <p className="font-mono text-xs text-slate-600">
                          {item.code} · {item.categoryName}
                        </p>
                      </div>
                      {isSelected ? (
                        <span className="font-mono text-xs font-semibold text-teal-700">
                          Dipilih
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : null}

        {/* Info Aset Terpilih & Aturan */}
        {selectedAsset ? (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <p className="font-semibold text-slate-900">
              {selectedAsset.name}{" "}
              <span className="font-mono font-normal text-slate-600">
                ({selectedAsset.code})
              </span>
            </p>
            <p className="mt-1">
              Maks. pinjam:{" "}
              <strong className="font-mono">{maxLoanDays} hari</strong> · Tarif
              denda:{" "}
              <strong className="font-mono">
                {formatRupiah(dailyFine)}/hari
              </strong>
            </p>
            <p className="mt-1 text-slate-600">
              Pengajuan akan masuk sebagai <strong>Draf</strong> dan aktif
              setelah disetujui Atasan / HR / Admin.
            </p>
          </div>
        ) : null}

        {/* Tanggal Pinjam & Jatuh Tempo */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="borrow-date"
              className="mb-1 block text-sm font-medium text-slate-800"
            >
              Tanggal Pinjam *
            </label>
            <Input
              id="borrow-date"
              type="date"
              value={dateBorrow}
              onChange={(e) => setDateBorrow(e.target.value)}
              required
            />
          </div>
          <div>
            <label
              htmlFor="due-date"
              className="mb-1 block text-sm font-medium text-slate-800"
            >
              Jatuh Tempo *
            </label>
            <Input
              id="due-date"
              type="date"
              value={dateDue}
              min={dateBorrow}
              onChange={(e) => setDateDue(e.target.value)}
              required
            />
          </div>
        </div>

        {/* Keperluan / Catatan */}
        <div>
          <label
            htmlFor="borrow-notes"
            className="mb-1 block text-sm font-medium text-slate-800"
          >
            Keperluan / Catatan
          </label>
          <textarea
            id="borrow-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Kunjungan operasional gudang Cikarang"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" disabled={submitting || !selectedAsset}>
            {submitting ? "Mengajukan..." : "Kirim Pengajuan (Draf)"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}