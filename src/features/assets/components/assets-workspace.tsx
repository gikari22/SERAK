"use client";

import { useMemo, useState } from "react";
import {
  ArrowCounterClockwise,
  CheckCircle,
  MagnifyingGlass,
  Package,
  PencilSimple,
  Plus,
  Printer,
  WarningOctagon,
} from "@phosphor-icons/react/ssr";
import { formatDateWib, formatRupiah } from "@/shared/lib/format";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import {
  Button,
  Card,
  CardBody,
  EmptyState,
  Input,
  ResponsiveDataList,
  Select,
  StatusBadge,
} from "@/shared/ui";
import { AssetFormModal } from "@/features/assets/components/asset-form-modal";
import { BorrowAssetModal } from "@/features/assets/components/borrow-asset-modal";
import { LoanPrintPreviewModal } from "@/features/assets/components/loan-print-preview-modal";
import { ReturnAssetModal } from "@/features/assets/components/return-asset-modal";
import {
  calculateLoanFinePreview,
  MOCK_ASSET_CATEGORIES,
  MOCK_ASSET_LOANS,
  MOCK_ASSET_POLICY,
  MOCK_ASSETS,
  MOCK_REFERENCE_DATE,
} from "@/features/assets/mock-data";
import type {
  AssetCatalogItem,
  AssetLoanRecord,
  AssetStatus,
  CatalogStatusFilter,
  LoanStatusFilter,
} from "@/features/assets/types";

type AssetsTab = "catalog" | "loans";

const ASSET_CARD_ACCENT: Record<string, string> = {
  tersedia: "border-l-emerald-700",
  dipinjam: "border-l-sky-600",
  terlambat: "border-l-red-700",
  rusak: "border-l-rose-700",
};

const LOAN_CARD_ACCENT: Record<string, string> = {
  draft: "border-l-slate-400",
  dipinjam: "border-l-sky-600",
  terlambat: "border-l-red-700",
  dikembalikan: "border-l-teal-700",
  dibatalkan: "border-l-slate-400",
};

export function AssetsWorkspace({ actor }: { actor: ActiveEmployeeSession }) {
  const canManageAssets = actor.role === "hr_ga" || actor.role === "admin";

  const [tab, setTab] = useState<AssetsTab>("catalog");
  const [assets, setAssets] = useState<AssetCatalogItem[]>(() =>
    MOCK_ASSETS.map((item) => ({ ...item })),
  );
  const [loans, setLoans] = useState<AssetLoanRecord[]>(() =>
    MOCK_ASSET_LOANS.map((item) => ({ ...item })),
  );

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [catalogStatusFilter, setCatalogStatusFilter] =
    useState<CatalogStatusFilter>("all");
  const [loanStatusFilter, setLoanStatusFilter] =
    useState<LoanStatusFilter>("all");

  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Modals
  const [borrowTarget, setBorrowTarget] = useState<AssetCatalogItem | null>(
    null,
  );
  const [returnTarget, setReturnTarget] = useState<AssetLoanRecord | null>(
    null,
  );
  const [printTarget, setPrintTarget] = useState<AssetLoanRecord | null>(null);
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<AssetCatalogItem | null>(
    null,
  );

  const categoryMap = useMemo(
    () => new Map(MOCK_ASSET_CATEGORIES.map((cat) => [cat.id, cat])),
    [],
  );

  // Peta pinjaman aktif per assetId untuk mendeteksi status `terlambat` pada katalog
  const activeLoanByAssetId = useMemo(() => {
    const map = new Map<string, AssetLoanRecord>();
    for (const loan of loans) {
      if (loan.status === "dipinjam" || loan.status === "terlambat") {
        map.set(loan.assetId, loan);
      }
    }
    return map;
  }, [loans]);

  function getCatalogDisplayStatus(
    asset: AssetCatalogItem,
  ): "tersedia" | "dipinjam" | "terlambat" | "rusak" {
    if (asset.status === "dipinjam") {
      const activeLoan = activeLoanByAssetId.get(asset.id);
      if (activeLoan?.status === "terlambat") {
        return "terlambat";
      }
      return "dipinjam";
    }
    return asset.status;
  }

  // Ringkasan angka atas
  const summary = useMemo(() => {
    const availableCount = assets.filter((a) => a.status === "tersedia").length;
    const borrowedCount = assets.filter((a) => a.status === "dipinjam").length;
    const damagedCount = assets.filter((a) => a.status === "rusak").length;
    const overdueLoans = loans.filter((l) => l.status === "terlambat");
    const runningFineTotal = overdueLoans.reduce((total, loan) => {
      const preview = calculateLoanFinePreview({
        dateDue: loan.dateDue,
        comparisonDate: MOCK_REFERENCE_DATE,
        policy: MOCK_ASSET_POLICY,
        category: categoryMap.get(loan.categoryId),
      });
      return total + preview.fineAmount;
    }, 0);

    return {
      availableCount,
      borrowedCount,
      damagedCount,
      overdueCount: overdueLoans.length,
      runningFineTotal,
    };
  }, [assets, loans, categoryMap]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((asset) => {
      if (categoryFilter !== "all" && asset.categoryId !== categoryFilter) {
        return false;
      }
      const displayStatus = getCatalogDisplayStatus(asset);
      if (
        catalogStatusFilter !== "all" &&
        displayStatus !== catalogStatusFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${asset.code} ${asset.name} ${asset.categoryName} ${asset.conditionNote ?? ""}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [assets, search, categoryFilter, catalogStatusFilter, activeLoanByAssetId]);

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loans.filter((loan) => {
      if (categoryFilter !== "all" && loan.categoryId !== categoryFilter) {
        return false;
      }
      if (loanStatusFilter !== "all" && loan.status !== loanStatusFilter) {
        return false;
      }
      if (q) {
        const hay = `${loan.loanNo} ${loan.assetCode} ${loan.assetName} ${loan.borrowerName} ${loan.borrowerNik}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [loans, search, categoryFilter, loanStatusFilter]);

  function handleBorrowSubmit(payload: {
    assetId: string;
    dateBorrow: string;
    dateDue: string;
    notes: string;
  }) {
    const asset = assets.find((a) => a.id === payload.assetId);
    if (!asset) {
      return;
    }
    const nextNumber = String(loans.length + 1).padStart(4, "0");
    const loanNo = `PINJ/2026/${nextNumber}`;
    const newLoan: AssetLoanRecord = {
      id: `loan-mock-${Date.now()}`,
      loanNo,
      employeeId: actor.id,
      borrowerNik: actor.nik,
      borrowerName: actor.fullName,
      borrowerDepartment: "Departemen Aktif",
      assetId: asset.id,
      assetCode: asset.code,
      assetName: asset.name,
      categoryId: asset.categoryId,
      categoryName: asset.categoryName,
      dateBorrow: payload.dateBorrow,
      dateDue: payload.dateDue,
      dateReturn: null,
      status: "draft",
      notes: payload.notes,
      dailyFineSnapshot: null,
      lateDaysSnapshot: null,
      fineAmountSnapshot: null,
      confirmedByName: null,
      returnedByName: null,
      createdAt: "2026-12-25T10:00:00.000Z",
      updatedAt: "2026-12-25T10:00:00.000Z",
    };

    // TODO: connect to Server Action
    setLoans((prev) => [newLoan, ...prev]);
    setTab("loans");
    setFeedbackBanner(
      `Pengajuan pinjam ${loanNo} untuk ${asset.code} berhasil dibuat (mode simulasi UI).`,
    );
  }

  function handleConfirmReturn(payload: {
    loanId: string;
    dateReturn: string;
    dailyFineSnapshot: number;
    lateDaysSnapshot: number;
    fineAmountSnapshot: number;
    markDamaged: boolean;
    conditionNote: string;
    notes: string;
  }) {
    const targetLoan = loans.find((l) => l.id === payload.loanId);
    if (!targetLoan) {
      return;
    }

    // TODO: connect to Server Action
    setLoans((prev) =>
      prev.map((loan) =>
        loan.id === payload.loanId
          ? {
              ...loan,
              dateReturn: payload.dateReturn,
              status: "dikembalikan",
              dailyFineSnapshot: payload.dailyFineSnapshot,
              lateDaysSnapshot: payload.lateDaysSnapshot,
              fineAmountSnapshot: payload.fineAmountSnapshot,
              returnedByName: actor.fullName,
              notes: payload.notes || loan.notes,
              updatedAt: "2026-12-25T10:00:00.000Z",
            }
          : loan,
      ),
    );

    setAssets((prev) =>
      prev.map((asset) =>
        asset.id === targetLoan.assetId
          ? {
              ...asset,
              status: payload.markDamaged ? "rusak" : "tersedia",
              conditionNote: payload.markDamaged
                ? payload.conditionNote
                : asset.conditionNote,
              updatedAt: "2026-12-25T10:00:00.000Z",
            }
          : asset,
      ),
    );

    setFeedbackBanner(
      `Pengembalian ${targetLoan.loanNo} dikonfirmasi. Snapshot denda final: ${formatRupiah(payload.fineAmountSnapshot)}${payload.markDamaged ? " — aset ditandai rusak." : "."}`,
    );
  }

  function handleSaveAsset(payload: {
    id?: string;
    code: string;
    name: string;
    categoryId: string;
    status: AssetStatus;
    conditionNote: string;
  }) {
    const category = categoryMap.get(payload.categoryId);
    // TODO: connect to Server Action
    if (payload.id) {
      setAssets((prev) =>
        prev.map((asset) =>
          asset.id === payload.id
            ? {
                ...asset,
                code: payload.code,
                name: payload.name,
                categoryId: payload.categoryId,
                categoryName: category?.name ?? asset.categoryName,
                status: payload.status,
                conditionNote: payload.conditionNote || null,
                updatedAt: "2026-12-25T10:00:00.000Z",
              }
            : asset,
        ),
      );
      setFeedbackBanner(`Data aset ${payload.code} berhasil diperbarui.`);
    } else {
      const created: AssetCatalogItem = {
        id: `ast-mock-${Date.now()}`,
        code: payload.code,
        name: payload.name,
        categoryId: payload.categoryId,
        categoryName: category?.name ?? "-",
        status: payload.status,
        conditionNote: payload.conditionNote || null,
        createdAt: "2026-12-25T10:00:00.000Z",
        updatedAt: "2026-12-25T10:00:00.000Z",
      };
      setAssets((prev) => [created, ...prev]);
      setFeedbackBanner(`Aset baru ${payload.code} ditambahkan ke katalog.`);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="label-micro text-slate-600">Operasional & GA</p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-slate-900">
            Aset & Peminjaman
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Katalog aset ERP, anti double-borrow, kalkulasi denda dinamis, dan
            bukti cetak PDF A4 (<span className="font-mono">PINJ/YYYY/XXXX</span>).
          </p>
        </div>

        {canManageAssets ? (
          <Button
            onClick={() => {
              setEditingAsset(null);
              setIsAssetModalOpen(true);
            }}
          >
            <Plus size={18} weight="regular" aria-hidden="true" />
            <span>Tambah Aset</span>
          </Button>
        ) : null}
      </header>

      {/* Feedback Banner */}
      {feedbackBanner ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-[3px] border-emerald-300 border-l-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle
              size={18}
              weight="regular"
              aria-hidden="true"
              className="shrink-0 text-emerald-700"
            />
            <span>{feedbackBanner}</span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setFeedbackBanner(null)}
          >
            Tutup
          </Button>
        </div>
      ) : null}

      {/* Ringkasan Metrik */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="border-l-[3px] border-l-emerald-700">
          <CardBody>
            <p className="label-micro text-slate-600">Tersedia</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-800">
              {summary.availableCount}
            </p>
            <p className="text-xs text-slate-600">Siap diajukan pinjam</p>
          </CardBody>
        </Card>

        <Card className="border-l-[3px] border-l-sky-600">
          <CardBody>
            <p className="label-micro text-slate-600">Sedang Dipinjam</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-sky-800">
              {summary.borrowedCount}
            </p>
            <p className="text-xs text-slate-600">Aktif di lapangan</p>
          </CardBody>
        </Card>

        <Card className="border-l-[3px] border-l-red-700">
          <CardBody>
            <p className="label-micro text-slate-600">Terlambat & Denda</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-red-700">
              {summary.overdueCount}
              <span className="ml-1.5 text-xs font-semibold text-slate-600">
                unit
              </span>
            </p>
            <p className="font-mono text-xs font-semibold tabular-nums text-red-700">
              {formatRupiah(summary.runningFineTotal)}
            </p>
          </CardBody>
        </Card>

        <Card className="border-l-[3px] border-l-rose-700">
          <CardBody>
            <p className="label-micro text-slate-600">Aset Rusak</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-rose-900">
              {summary.damagedCount}
            </p>
            <p className="text-xs text-slate-600">Nonaktif sementara</p>
          </CardBody>
        </Card>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Tampilan modul aset"
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "catalog"}
          onClick={() => setTab("catalog")}
          className={[
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors",
            tab === "catalog"
              ? "border-teal-700 bg-teal-700 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
          ].join(" ")}
        >
          <Package size={18} weight="regular" aria-hidden="true" />
          <span>Katalog Aset</span>
          <span className="font-mono text-xs tabular-nums opacity-85">
            ({assets.length})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "loans"}
          onClick={() => setTab("loans")}
          className={[
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors",
            tab === "loans"
              ? "border-teal-700 bg-teal-700 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
          ].join(" ")}
        >
          <ArrowCounterClockwise size={18} weight="regular" aria-hidden="true" />
          <span>Riwayat Peminjaman</span>
          <span className="font-mono text-xs tabular-nums opacity-85">
            ({loans.length})
          </span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div className="relative">
          <label htmlFor="assets-search" className="sr-only">
            Cari kode aset, nama aset, atau nomor pinjaman
          </label>
          <MagnifyingGlass
            size={18}
            weight="regular"
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            id="assets-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === "catalog"
                ? "Cari kode ERP atau nama aset..."
                : "Cari PINJ/2026, kode, peminjam..."
            }
            className="pl-10"
          />
        </div>

        <Select
          aria-label="Filter kategori aset"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">Semua Kategori</option>
          {MOCK_ASSET_CATEGORIES.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </Select>

        {tab === "catalog" ? (
          <Select
            aria-label="Filter status katalog aset"
            value={catalogStatusFilter}
            onChange={(e) =>
              setCatalogStatusFilter(e.target.value as CatalogStatusFilter)
            }
          >
            <option value="all">Semua Status</option>
            <option value="tersedia">Tersedia</option>
            <option value="dipinjam">Dipinjam</option>
            <option value="terlambat">Terlambat</option>
            <option value="rusak">Rusak</option>
          </Select>
        ) : (
          <Select
            aria-label="Filter status peminjaman"
            value={loanStatusFilter}
            onChange={(e) =>
              setLoanStatusFilter(e.target.value as LoanStatusFilter)
            }
          >
            <option value="all">Semua Status</option>
            <option value="dipinjam">Dipinjam</option>
            <option value="terlambat">Terlambat</option>
            <option value="draft">Draf</option>
            <option value="dikembalikan">Dikembalikan</option>
            <option value="dibatalkan">Dibatalkan</option>
          </Select>
        )}
      </div>

      {/* Tab Content */}
      {tab === "catalog" ? (
        <ResponsiveDataList
          items={filteredAssets}
          keyExtractor={(item) => item.id}
          emptyState={
            <EmptyState
              icon={<Package size={36} weight="regular" />}
              title="Tidak ada aset yang cocok"
              description="Ubah kata kunci pencarian atau filter kategori/status untuk melihat aset lain."
            />
          }
          columns={[
            {
              key: "code",
              header: "Kode Aset",
              render: (item) => (
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                  {item.code}
                </span>
              ),
            },
            {
              key: "name",
              header: "Nama & Kondisi",
              render: (item) => (
                <div>
                  <p className="font-semibold text-slate-900">{item.name}</p>
                  <p className="text-xs text-slate-600">
                    {item.conditionNote ?? "Tidak ada catatan tambahan."}
                  </p>
                </div>
              ),
            },
            {
              key: "category",
              header: "Kategori & Tarif Denda",
              render: (item) => {
                const cat = categoryMap.get(item.categoryId);
                const rate =
                  cat?.dailyFineOverride ?? MOCK_ASSET_POLICY.defaultDailyFine;
                return (
                  <div>
                    <p className="text-slate-900">{item.categoryName}</p>
                    <p className="font-mono text-xs tabular-nums text-slate-600">
                      {formatRupiah(rate)}/hari
                    </p>
                  </div>
                );
              },
            },
            {
              key: "status",
              header: "Status",
              render: (item) => {
                const displayStatus = getCatalogDisplayStatus(item);
                if (displayStatus === "terlambat") {
                  const loan = activeLoanByAssetId.get(item.id);
                  const preview = loan
                    ? calculateLoanFinePreview({
                        dateDue: loan.dateDue,
                        comparisonDate: MOCK_REFERENCE_DATE,
                        policy: MOCK_ASSET_POLICY,
                        category: categoryMap.get(item.categoryId),
                      })
                    : null;
                  return (
                    <div className="space-y-1">
                      <StatusBadge domain="loan" status="terlambat" />
                      {preview ? (
                        <p className="font-mono text-[11px] font-semibold tabular-nums text-red-700">
                          +{preview.rawOverdueDays} hari ·{" "}
                          {formatRupiah(preview.fineAmount)}
                        </p>
                      ) : null}
                    </div>
                  );
                }
                return <StatusBadge domain="asset" status={displayStatus} />;
              },
            },
            {
              key: "actions",
              header: "Aksi",
              align: "right",
              render: (item) => {
                const activeLoan = activeLoanByAssetId.get(item.id);
                return (
                  <div className="flex flex-wrap justify-end gap-2">
                    {item.status === "tersedia" ? (
                      <Button size="sm" onClick={() => setBorrowTarget(item)}>
                        Pinjam
                      </Button>
                    ) : null}
                    {activeLoan && canManageAssets ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setReturnTarget(activeLoan)}
                      >
                        Kembalikan
                      </Button>
                    ) : null}
                    {canManageAssets ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingAsset(item);
                          setIsAssetModalOpen(true);
                        }}
                      >
                        <PencilSimple
                          size={16}
                          weight="regular"
                          aria-hidden="true"
                        />
                        <span>Edit</span>
                      </Button>
                    ) : null}
                  </div>
                );
              },
            },
          ]}
          renderMobileCard={(item) => {
            const displayStatus = getCatalogDisplayStatus(item);
            const activeLoan = activeLoanByAssetId.get(item.id);
            const cat = categoryMap.get(item.categoryId);
            const rate =
              cat?.dailyFineOverride ?? MOCK_ASSET_POLICY.defaultDailyFine;

            return (
              <div
                className={`rounded-lg border border-l-[3px] border-slate-200 bg-white p-4 ${ASSET_CARD_ACCENT[displayStatus] ?? "border-l-slate-400"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-600">
                    {item.code}
                  </span>
                  {displayStatus === "terlambat" ? (
                    <StatusBadge domain="loan" status="terlambat" />
                  ) : (
                    <StatusBadge domain="asset" status={displayStatus} />
                  )}
                </div>
                <p className="mt-1.5 text-base font-semibold text-slate-900">
                  {item.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {item.categoryName} · Denda{" "}
                  <span className="font-mono font-semibold tabular-nums">
                    {formatRupiah(rate)}/hari
                  </span>
                </p>
                {item.conditionNote ? (
                  <p className="mt-1.5 text-xs text-slate-700">
                    {item.conditionNote}
                  </p>
                ) : null}
                {activeLoan ? (
                  <p className="mt-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                    Dipinjam oleh <strong>{activeLoan.borrowerName}</strong>{" "}
                    (jatuh tempo{" "}
                    <span className="font-mono tabular-nums">
                      {formatDateWib(activeLoan.dateDue)}
                    </span>
                    )
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {item.status === "tersedia" ? (
                    <Button
                      size="sm"
                      fullWidth={!canManageAssets}
                      className="flex-1"
                      onClick={() => setBorrowTarget(item)}
                    >
                      Pinjam Aset
                    </Button>
                  ) : null}
                  {activeLoan && canManageAssets ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1"
                      onClick={() => setReturnTarget(activeLoan)}
                    >
                      Kembalikan
                    </Button>
                  ) : null}
                  {canManageAssets ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditingAsset(item);
                        setIsAssetModalOpen(true);
                      }}
                    >
                      <PencilSimple
                        size={16}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>Edit</span>
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          }}
        />
      ) : (
        <ResponsiveDataList
          items={filteredLoans}
          keyExtractor={(loan) => loan.id}
          emptyState={
            <EmptyState
              icon={<WarningOctagon size={36} weight="regular" />}
              title="Belum ada transaksi peminjaman"
              description="Ubah filter pencarian/status atau ajukan peminjaman dari tab Katalog Aset."
            />
          }
          columns={[
            {
              key: "loanNo",
              header: "No. Dokumen",
              render: (loan) => (
                <div>
                  <p className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                    {loan.loanNo}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-slate-600">
                    {loan.assetCode}
                  </p>
                </div>
              ),
            },
            {
              key: "assetBorrower",
              header: "Aset & Peminjam",
              render: (loan) => (
                <div>
                  <p className="font-semibold text-slate-900">
                    {loan.assetName}
                  </p>
                  <p className="text-xs text-slate-600">
                    {loan.borrowerName} (
                    <span className="font-mono">{loan.borrowerNik}</span>)
                  </p>
                </div>
              ),
            },
            {
              key: "schedule",
              header: "Jadwal",
              render: (loan) => (
                <div className="font-mono text-xs tabular-nums text-slate-700">
                  <p>Pinjam: {formatDateWib(loan.dateBorrow)}</p>
                  <p>Tempo: {formatDateWib(loan.dateDue)}</p>
                  {loan.dateReturn ? (
                    <p className="text-teal-700">
                      Kembali: {formatDateWib(loan.dateReturn)}
                    </p>
                  ) : null}
                </div>
              ),
            },
            {
              key: "statusFine",
              header: "Status & Denda",
              align: "right",
              render: (loan) => {
                const isReturned = loan.status === "dikembalikan";
                const isActive =
                  loan.status === "dipinjam" || loan.status === "terlambat";
                const preview = isActive
                  ? calculateLoanFinePreview({
                      dateDue: loan.dateDue,
                      comparisonDate: MOCK_REFERENCE_DATE,
                      policy: MOCK_ASSET_POLICY,
                      category: categoryMap.get(loan.categoryId),
                    })
                  : null;
                const fineAmount = isReturned
                  ? (loan.fineAmountSnapshot ?? 0)
                  : (preview?.fineAmount ?? 0);

                return (
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge domain="loan" status={loan.status} />
                    {fineAmount > 0 ? (
                      <span className="font-mono text-xs font-semibold tabular-nums text-red-700">
                        {formatRupiah(fineAmount)}
                        {isReturned
                          ? ` (${loan.lateDaysSnapshot ?? 0}h)`
                          : ` (+${preview?.rawOverdueDays ?? 0}h)`}
                      </span>
                    ) : isReturned ? (
                      <span className="font-mono text-xs tabular-nums text-slate-600">
                        Rp 0
                      </span>
                    ) : null}
                  </div>
                );
              },
            },
            {
              key: "actions",
              header: "Aksi",
              align: "right",
              render: (loan) => (
                <div className="flex flex-wrap justify-end gap-2">
                  {(loan.status === "dipinjam" ||
                    loan.status === "terlambat") &&
                  canManageAssets ? (
                    <Button
                      size="sm"
                      onClick={() => setReturnTarget(loan)}
                    >
                      Kembalikan
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setPrintTarget(loan)}
                  >
                    <Printer size={16} weight="regular" aria-hidden="true" />
                    <span>Bukti PDF</span>
                  </Button>
                </div>
              ),
            },
          ]}
          renderMobileCard={(loan) => {
            const isReturned = loan.status === "dikembalikan";
            const isActive =
              loan.status === "dipinjam" || loan.status === "terlambat";
            const preview = isActive
              ? calculateLoanFinePreview({
                  dateDue: loan.dateDue,
                  comparisonDate: MOCK_REFERENCE_DATE,
                  policy: MOCK_ASSET_POLICY,
                  category: categoryMap.get(loan.categoryId),
                })
              : null;
            const fineAmount = isReturned
              ? (loan.fineAmountSnapshot ?? 0)
              : (preview?.fineAmount ?? 0);

            return (
              <div
                className={`rounded-lg border border-l-[3px] border-slate-200 bg-white p-4 ${LOAN_CARD_ACCENT[loan.status] ?? "border-l-slate-400"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                    {loan.loanNo}
                  </span>
                  <StatusBadge domain="loan" status={loan.status} />
                </div>
                <p className="mt-1.5 text-base font-semibold text-slate-900">
                  {loan.assetName}
                </p>
                <p className="text-xs text-slate-600">
                  <span className="font-mono">{loan.assetCode}</span> ·{" "}
                  {loan.borrowerName} (
                  <span className="font-mono">{loan.borrowerNik}</span>)
                </p>
                <dl className="mt-2.5 grid grid-cols-2 gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs">
                  <div>
                    <dt className="text-slate-500">Jatuh Tempo</dt>
                    <dd className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatDateWib(loan.dateDue)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">
                      {isReturned ? "Denda Final" : "Denda Berjalan"}
                    </dt>
                    <dd
                      className={`font-mono font-semibold tabular-nums ${fineAmount > 0 ? "text-red-700" : "text-slate-900"}`}
                    >
                      {formatRupiah(fineAmount)}
                    </dd>
                  </div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {isActive && canManageAssets ? (
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => setReturnTarget(loan)}
                    >
                      Kembalikan Aset
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="secondary"
                    className={isActive && canManageAssets ? "" : "flex-1"}
                    onClick={() => setPrintTarget(loan)}
                  >
                    <Printer size={16} weight="regular" aria-hidden="true" />
                    <span>Preview Cetak A4</span>
                  </Button>
                </div>
              </div>
            );
          }}
        />
      )}

      {/* Modals */}
      <BorrowAssetModal
        open={Boolean(borrowTarget)}
        onClose={() => setBorrowTarget(null)}
        asset={borrowTarget}
        category={
          borrowTarget ? (categoryMap.get(borrowTarget.categoryId) ?? null) : null
        }
        onSubmitBorrow={handleBorrowSubmit}
      />

      <ReturnAssetModal
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        loan={returnTarget}
        category={
          returnTarget ? (categoryMap.get(returnTarget.categoryId) ?? null) : null
        }
        onConfirmReturn={handleConfirmReturn}
      />

      <LoanPrintPreviewModal
        open={Boolean(printTarget)}
        onClose={() => setPrintTarget(null)}
        loan={printTarget}
        category={
          printTarget ? (categoryMap.get(printTarget.categoryId) ?? null) : null
        }
      />

      {canManageAssets ? (
        <AssetFormModal
          open={isAssetModalOpen}
          onClose={() => {
            setIsAssetModalOpen(false);
            setEditingAsset(null);
          }}
          categories={MOCK_ASSET_CATEGORIES}
          editing={editingAsset}
          onSaveAsset={handleSaveAsset}
        />
      ) : null}
    </div>
  );
}
