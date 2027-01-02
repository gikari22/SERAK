"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowCounterClockwise,
  ArrowsLeftRight,
  Buildings,
  ChatCircleText,
  CheckCircle,
  CloudCheck,
  MagnifyingGlass,
  MapPin,
  Package,
  PencilSimple,
  Plus,
  Printer,
  User,
  Warehouse,
  WarningOctagon,
  Wrench,
} from "@phosphor-icons/react/ssr";
import type { AssetLoanPolicySetting } from "@/shared/constants/defaults";
import { isDemoMode } from "@/shared/lib/demo";
import { formatDateWib, formatRupiah } from "@/shared/lib/format";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import {
  Button,
  Card,
  CardBody,
  Drawer,
  EmptyState,
  Input,
  ResponsiveDataList,
  Select,
  StatusBadge,
} from "@/shared/ui";
import { RecordChatter } from "@/features/chatter/components/record-chatter";
import { useEnabledModules } from "@/features/feature-flags/context";
import {
  assignInventoryAssetAction,
  borrowAssetAction,
  createAssetAction,
  reportAssetMaintenanceAction,
  returnAssetAction,
  updateAssetAction,
} from "@/features/assets/actions";
import { AssetFormModal } from "@/features/assets/components/asset-form-modal";
import { AssignInventoryModal } from "@/features/assets/components/assign-inventory-modal";
import { BorrowAssetModal } from "@/features/assets/components/borrow-asset-modal";
import { LoanPrintPreviewModal } from "@/features/assets/components/loan-print-preview-modal";
import { ReportMaintenanceModal } from "@/features/assets/components/report-maintenance-modal";
import { ReturnAssetModal } from "@/features/assets/components/return-asset-modal";
import { calculateLoanFinePreview } from "@/features/assets/mock-data";
import type {
  AssetAllocationMode,
  AssetCatalogItem,
  AssetCategoryRecord,
  AssetLoanRecord,
  AssetStatus,
  CatalogStatusFilter,
  InventoryPicFilter,
  InventoryPicType,
  LoanStatusFilter,
} from "@/features/assets/types";
import type {
  ApproverOption,
  DepartmentOption,
} from "@/features/employees/types";
import { SaasTabPanel } from "@/features/subscriptions/components/saas-tab-panel";
import type { SubscriptionsWorkspaceBundle } from "@/features/subscriptions/types";

type AssetsTab = "catalog" | "inventory" | "saas" | "loans";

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

export function AssetsWorkspace({
  actor,
  categories,
  assets: initialAssets,
  loans: initialLoans,
  employees,
  departments,
  globalPolicy,
  subscriptionsBundle,
  todayIso,
}: {
  actor: ActiveEmployeeSession;
  categories: AssetCategoryRecord[];
  assets: AssetCatalogItem[];
  loans: AssetLoanRecord[];
  employees: ApproverOption[];
  departments: DepartmentOption[];
  globalPolicy: AssetLoanPolicySetting;
  subscriptionsBundle: SubscriptionsWorkspaceBundle;
  todayIso: string;
}) {
  const router = useRouter();
  const canManageAssets = actor.role === "hr_ga" || actor.role === "admin";
  const isLead = actor.role === "lead";

  const [assets, setAssets] = useState<AssetCatalogItem[]>(initialAssets);
  const [loans, setLoans] = useState<AssetLoanRecord[]>(initialLoans);

  useEffect(() => {
    setAssets(initialAssets);
  }, [initialAssets]);

  useEffect(() => {
    setLoans(initialLoans);
  }, [initialLoans]);

  const [tab, setTab] = useState<AssetsTab>("catalog");
  const { chatter: chatterEnabled } = useEnabledModules();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [catalogStatusFilter, setCatalogStatusFilter] =
    useState<CatalogStatusFilter>("all");
  const [inventoryPicFilter, setInventoryPicFilter] =
    useState<InventoryPicFilter>("all");
  const [loanStatusFilter, setLoanStatusFilter] =
    useState<LoanStatusFilter>("all");

  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Modals
  const [isBorrowModalOpen, setIsBorrowModalOpen] = useState(false);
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
  const [assignTarget, setAssignTarget] = useState<AssetCatalogItem | null>(
    null,
  );
  const [maintenanceTarget, setMaintenanceTarget] =
    useState<AssetCatalogItem | null>(null);
  const [isReportingMaintenance, setIsReportingMaintenance] = useState(false);
  const [chatterAsset, setChatterAsset] = useState<AssetCatalogItem | null>(
    null,
  );
  const [chatterLoan, setChatterLoan] = useState<AssetLoanRecord | null>(null);

  const categoryMap = useMemo(
    () => new Map(categories.map((cat) => [cat.id, cat])),
    [categories],
  );

  const employeeMap = useMemo(
    () => new Map(employees.map((emp) => [emp.id, emp])),
    [employees],
  );

  const departmentMap = useMemo(
    () => new Map(departments.map((dept) => [dept.id, dept])),
    [departments],
  );

  const poolAssets = useMemo(
    () => assets.filter((item) => item.allocationMode === "peminjaman"),
    [assets],
  );

  const visibleInventoryAssets = useMemo(() => {
    const inventoryOnly = assets.filter(
      (item) => item.allocationMode === "inventaris",
    );
    if (canManageAssets) {
      return inventoryOnly;
    }
    if (isLead) {
      return inventoryOnly.filter(
        (item) =>
          item.assignedEmployeeId === actor.id ||
          (item.ownerDepartmentId === actor.departmentId &&
            !item.assignedEmployeeId),
      );
    }
    return inventoryOnly.filter((item) => item.assignedEmployeeId === actor.id);
  }, [assets, canManageAssets, isLead, actor.id, actor.departmentId]);

  const availableAssets = useMemo(
    () => poolAssets.filter((item) => item.status === "tersedia"),
    [poolAssets],
  );

  const isLoanOverdue = useCallback(
    (loan: AssetLoanRecord) =>
      loan.status === "terlambat" ||
      (loan.status === "dipinjam" && loan.dateDue < todayIso),
    [todayIso],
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

  const getCatalogDisplayStatus = useCallback(
    (
      asset: AssetCatalogItem,
    ): "tersedia" | "dipinjam" | "terlambat" | "rusak" => {
      if (asset.status === "dipinjam") {
        const activeLoan = activeLoanByAssetId.get(asset.id);
        if (activeLoan && isLoanOverdue(activeLoan)) {
          return "terlambat";
        }
        return "dipinjam";
      }
      return asset.status;
    },
    [activeLoanByAssetId, isLoanOverdue],
  );

  // Ringkasan angka atas (aset pool peminjaman)
  const summary = useMemo(() => {
    const availableCount = poolAssets.filter(
      (a) => a.status === "tersedia",
    ).length;
    const borrowedCount = poolAssets.filter(
      (a) => a.status === "dipinjam",
    ).length;
    const damagedCount = poolAssets.filter((a) => a.status === "rusak").length;
    const overdueLoans = loans.filter((l) => isLoanOverdue(l));
    const runningFineTotal = overdueLoans.reduce((total, loan) => {
      const preview = calculateLoanFinePreview({
        dateDue: loan.dateDue,
        comparisonDate: todayIso,
        policy: globalPolicy,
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
  }, [poolAssets, loans, categoryMap, globalPolicy, todayIso, isLoanOverdue]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return poolAssets.filter((asset) => {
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
        const hay =
          `${asset.code} ${asset.name} ${asset.categoryName} ${asset.location ?? ""} ${asset.conditionNote ?? ""}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [
    poolAssets,
    search,
    categoryFilter,
    catalogStatusFilter,
    getCatalogDisplayStatus,
  ]);

  const filteredInventoryAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleInventoryAssets.filter((asset) => {
      if (categoryFilter !== "all" && asset.categoryId !== categoryFilter) {
        return false;
      }
      if (inventoryPicFilter === "employee" && !asset.assignedEmployeeId) {
        return false;
      }
      if (
        inventoryPicFilter === "department" &&
        (!asset.ownerDepartmentId || Boolean(asset.assignedEmployeeId))
      ) {
        return false;
      }
      if (
        inventoryPicFilter === "unassigned" &&
        (Boolean(asset.assignedEmployeeId) || Boolean(asset.ownerDepartmentId))
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${asset.code} ${asset.name} ${asset.categoryName} ${asset.location ?? ""} ${asset.assignedEmployeeName ?? ""} ${asset.ownerDepartmentCode ?? ""} ${asset.ownerDepartmentName ?? ""} ${asset.departmentLeadName ?? ""} ${asset.conditionNote ?? ""}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [visibleInventoryAssets, search, categoryFilter, inventoryPicFilter]);

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loans.filter((loan) => {
      if (categoryFilter !== "all" && loan.categoryId !== categoryFilter) {
        return false;
      }
      const effectiveStatus = isLoanOverdue(loan) ? "terlambat" : loan.status;
      if (loanStatusFilter !== "all" && effectiveStatus !== loanStatusFilter) {
        return false;
      }
      if (q) {
        const hay =
          `${loan.loanNo} ${loan.assetCode} ${loan.assetName} ${loan.borrowerName} ${loan.borrowerNik}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [loans, search, categoryFilter, loanStatusFilter, isLoanOverdue]);

  async function handleBorrowSubmit(payload: {
    assetId: string;
    dateBorrow: string;
    dateDue: string;
    notes: string;
  }) {
    setErrorBanner(null);
    const res = await borrowAssetAction({
      assetId: payload.assetId,
      dateBorrow: payload.dateBorrow,
      dateDue: payload.dateDue,
      notes: payload.notes || null,
    });
    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    setIsBorrowModalOpen(false);
    setBorrowTarget(null);
    setFeedbackBanner(res.message);
    setTab("loans");
    if (isDemoMode()) {
      const targetAsset = assets.find((a) => a.id === payload.assetId);
      const nowIso = new Date().toISOString();
      if (targetAsset) {
        const simulatedLoan: AssetLoanRecord = {
          id: "00000000-0000-4000-8000-000000009905",
          loanNo: `PINJ/${todayIso.slice(0, 4)}/${String(loans.length + 1).padStart(4, "0")}`,
          employeeId: actor.id,
          borrowerNik: actor.nik,
          borrowerName: actor.fullName,
          borrowerDepartment: "-",
          assetId: targetAsset.id,
          assetCode: targetAsset.code,
          assetName: targetAsset.name,
          categoryId: targetAsset.categoryId,
          categoryName: targetAsset.categoryName,
          dateBorrow: payload.dateBorrow,
          dateDue: payload.dateDue,
          dateReturn: null,
          returnedAt: null,
          status: "dipinjam",
          notes: payload.notes || null,
          dailyFineSnapshot: null,
          lateDaysSnapshot: null,
          fineAmountSnapshot: null,
          confirmedByName: actor.fullName,
          returnedByName: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setLoans((prev) => [simulatedLoan, ...prev]);
        setAssets((prev) =>
          prev.map((a) =>
            a.id === targetAsset.id
              ? {
                  ...a,
                  status: "dipinjam",
                  currentBorrowerName: actor.fullName,
                  updatedAt: nowIso,
                }
              : a,
          ),
        );
      }
      return;
    }
    router.refresh();
  }

  async function handleConfirmReturn(payload: {
    loanId: string;
    dateReturn: string;
    dailyFineSnapshot: number;
    lateDaysSnapshot: number;
    fineAmountSnapshot: number;
    markDamaged: boolean;
    conditionNote: string;
    notes: string;
  }) {
    setErrorBanner(null);
    const res = await returnAssetAction({
      loanId: payload.loanId,
      dateReturn: payload.dateReturn,
      markAsDamaged: payload.markDamaged,
      conditionNote: payload.conditionNote || null,
    });
    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    setFeedbackBanner(res.message);
    if (isDemoMode()) {
      const nowIso = new Date().toISOString();
      const targetLoan = loans.find((l) => l.id === payload.loanId);
      setLoans((prev) =>
        prev.map((l) =>
          l.id === payload.loanId
            ? {
                ...l,
                status: "dikembalikan",
                dateReturn: payload.dateReturn,
                returnedAt: nowIso,
                dailyFineSnapshot: payload.dailyFineSnapshot,
                lateDaysSnapshot: payload.lateDaysSnapshot,
                fineAmountSnapshot: payload.fineAmountSnapshot,
                returnedByName: actor.fullName,
                updatedAt: nowIso,
              }
            : l,
        ),
      );
      if (targetLoan) {
        setAssets((prev) =>
          prev.map((a) =>
            a.id === targetLoan.assetId
              ? {
                  ...a,
                  status: payload.markDamaged ? "rusak" : "tersedia",
                  currentBorrowerName: null,
                  conditionNote: payload.conditionNote || a.conditionNote,
                  updatedAt: nowIso,
                }
              : a,
          ),
        );
      }
      return;
    }
    router.refresh();
  }

  async function handleSaveAsset(payload: {
    id?: string;
    code: string;
    name: string;
    categoryId: string;
    allocationMode: AssetAllocationMode;
    assignedEmployeeId: string | null;
    ownerDepartmentId: string | null;
    maintenanceDepartmentId: string | null;
    location: string | null;
    status: AssetStatus;
    conditionNote: string;
  }) {
    setErrorBanner(null);
    const res = payload.id
      ? await updateAssetAction({
          id: payload.id,
          code: payload.code,
          name: payload.name,
          categoryId: payload.categoryId || null,
          allocationMode: payload.allocationMode,
          assignedEmployeeId: payload.assignedEmployeeId,
          ownerDepartmentId: payload.ownerDepartmentId,
          maintenanceDepartmentId: payload.maintenanceDepartmentId,
          location: payload.location,
          status: payload.status === "dipinjam" ? undefined : payload.status,
          conditionNote: payload.conditionNote || null,
        })
      : await createAssetAction({
          code: payload.code,
          name: payload.name,
          categoryId: payload.categoryId || null,
          allocationMode: payload.allocationMode,
          assignedEmployeeId: payload.assignedEmployeeId,
          ownerDepartmentId: payload.ownerDepartmentId,
          maintenanceDepartmentId: payload.maintenanceDepartmentId,
          location: payload.location,
          conditionNote: payload.conditionNote || null,
        });

    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    setFeedbackBanner(res.message);
    if (isDemoMode()) {
      const nowIso = new Date().toISOString();
      const cat = categoryMap.get(payload.categoryId);
      const assignedEmp = payload.assignedEmployeeId
        ? employeeMap.get(payload.assignedEmployeeId)
        : null;
      const ownerDept = payload.ownerDepartmentId
        ? departmentMap.get(payload.ownerDepartmentId)
        : null;
      const maintDept = payload.maintenanceDepartmentId
        ? departmentMap.get(payload.maintenanceDepartmentId)
        : null;
      const deptLead = ownerDept
        ? employees.find(
            (e) => e.role === "lead" && e.departmentName === ownerDept.name,
          )
        : null;

      if (payload.id) {
        setAssets((prev) =>
          prev.map((a) =>
            a.id === payload.id
              ? {
                  ...a,
                  code: payload.code.trim().toUpperCase(),
                  name: payload.name.trim(),
                  categoryId: payload.categoryId || a.categoryId,
                  categoryName: cat?.name ?? a.categoryName,
                  allocationMode: payload.allocationMode,
                  assignedEmployeeId: payload.assignedEmployeeId,
                  assignedEmployeeName: assignedEmp?.fullName ?? null,
                  ownerDepartmentId: payload.ownerDepartmentId,
                  ownerDepartmentCode: ownerDept?.code ?? null,
                  ownerDepartmentName: ownerDept?.name ?? null,
                  departmentLeadName:
                    ownerDept && !assignedEmp
                      ? (deptLead?.fullName ?? null)
                      : null,
                  maintenanceDepartmentId: payload.maintenanceDepartmentId,
                  maintenanceDepartmentCode: maintDept?.code ?? null,
                  maintenanceDepartmentName: maintDept?.name ?? null,
                  location: payload.location,
                  assignedAt:
                    payload.assignedEmployeeId || payload.ownerDepartmentId
                      ? (a.assignedAt ?? nowIso)
                      : null,
                  status:
                    payload.status === "dipinjam" ? a.status : payload.status,
                  conditionNote: payload.conditionNote || null,
                  updatedAt: nowIso,
                }
              : a,
          ),
        );
      } else {
        const created: AssetCatalogItem = {
          id: `00000000-0000-4000-8000-${String(Date.now()).slice(-12)}`,
          code: payload.code.trim().toUpperCase(),
          name: payload.name.trim(),
          categoryId: payload.categoryId || categories[0]?.id || "",
          categoryName: cat?.name ?? "Umum",
          allocationMode: payload.allocationMode,
          assignedEmployeeId: payload.assignedEmployeeId,
          assignedEmployeeName: assignedEmp?.fullName ?? null,
          ownerDepartmentId: payload.ownerDepartmentId,
          ownerDepartmentCode: ownerDept?.code ?? null,
          ownerDepartmentName: ownerDept?.name ?? null,
          departmentLeadName:
            ownerDept && !assignedEmp ? (deptLead?.fullName ?? null) : null,
          maintenanceDepartmentId: payload.maintenanceDepartmentId,
          maintenanceDepartmentCode: maintDept?.code ?? null,
          maintenanceDepartmentName: maintDept?.name ?? null,
          location: payload.location,
          assignedAt:
            payload.assignedEmployeeId || payload.ownerDepartmentId
              ? nowIso
              : null,
          status: "tersedia",
          conditionNote: payload.conditionNote || null,
          currentBorrowerName: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setAssets((prev) => [created, ...prev]);
      }
      return;
    }
    router.refresh();
  }

  async function handleReportMaintenance(payload: {
    assetId: string;
    issueDescription: string;
  }) {
    setErrorBanner(null);
    setIsReportingMaintenance(true);
    try {
      const res = await reportAssetMaintenanceAction(payload);
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setMaintenanceTarget(null);
      setFeedbackBanner(res.message);

      if (isDemoMode()) {
        const nowIso = new Date().toISOString();
        setAssets((prev) =>
          prev.map((a) =>
            a.id === payload.assetId
              ? {
                  ...a,
                  status: a.status === "dipinjam" ? "dipinjam" : "rusak",
                  conditionNote: payload.issueDescription,
                  updatedAt: nowIso,
                }
              : a,
          ),
        );
        return;
      }

      router.refresh();
    } finally {
      setIsReportingMaintenance(false);
    }
  }

  async function handleAssignInventory(payload: {
    assetId: string;
    picType: InventoryPicType;
    assignedEmployeeId: string | null;
    ownerDepartmentId: string | null;
    location: string | null;
    note: string | null;
  }) {
    setErrorBanner(null);
    const res = await assignInventoryAssetAction(payload);
    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    setFeedbackBanner(res.message);
    if (isDemoMode()) {
      const nowIso = new Date().toISOString();
      const assignedEmp = payload.assignedEmployeeId
        ? employeeMap.get(payload.assignedEmployeeId)
        : null;
      const ownerDept = payload.ownerDepartmentId
        ? departmentMap.get(payload.ownerDepartmentId)
        : null;
      const deptLead = ownerDept
        ? employees.find(
            (e) => e.role === "lead" && e.departmentName === ownerDept.name,
          )
        : null;

      setAssets((prev) =>
        prev.map((a) =>
          a.id === payload.assetId
            ? {
                ...a,
                assignedEmployeeId:
                  payload.picType === "employee"
                    ? payload.assignedEmployeeId
                    : null,
                assignedEmployeeName:
                  payload.picType === "employee"
                    ? (assignedEmp?.fullName ?? null)
                    : null,
                ownerDepartmentId:
                  payload.picType === "department"
                    ? payload.ownerDepartmentId
                    : null,
                ownerDepartmentCode:
                  payload.picType === "department"
                    ? (ownerDept?.code ?? null)
                    : null,
                ownerDepartmentName:
                  payload.picType === "department"
                    ? (ownerDept?.name ?? null)
                    : null,
                departmentLeadName:
                  payload.picType === "department"
                    ? (deptLead?.fullName ?? null)
                    : null,
                location: payload.location,
                assignedAt: payload.picType === "unassigned" ? null : nowIso,
                updatedAt: nowIso,
              }
            : a,
        ),
      );
      return;
    }
    router.refresh();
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
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={canManageAssets ? "secondary" : undefined}
            disabled={availableAssets.length === 0}
            onClick={() => {
              setBorrowTarget(null);
              setIsBorrowModalOpen(true);
            }}
          >
            <Package size={18} weight="regular" aria-hidden="true" />
            <span>Ajukan Pinjam</span>
          </Button>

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
        </div>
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

      {/* Error Banner */}
      {errorBanner ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-[3px] border-red-300 border-l-red-700 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <span>{errorBanner}</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setErrorBanner(null)}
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
            ({poolAssets.length})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "inventory"}
          onClick={() => setTab("inventory")}
          className={[
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors",
            tab === "inventory"
              ? "border-teal-700 bg-teal-700 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
          ].join(" ")}
        >
          <MapPin size={18} weight="regular" aria-hidden="true" />
          <span>Inventaris & Lokasi</span>
          <span className="font-mono text-xs tabular-nums opacity-85">
            ({visibleInventoryAssets.length})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "saas"}
          onClick={() => setTab("saas")}
          className={[
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors",
            tab === "saas"
              ? "border-teal-700 bg-teal-700 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
          ].join(" ")}
        >
          <CloudCheck size={18} weight="regular" aria-hidden="true" />
          <span>Lisensi & SaaS</span>
          <span className="font-mono text-xs tabular-nums opacity-85">
            (
            {subscriptionsBundle.accessMode === "self"
              ? subscriptionsBundle.mySeats.length
              : subscriptionsBundle.subscriptions.length}
            )
          </span>
          {subscriptionsBundle.summary &&
          subscriptionsBundle.summary.dueSoonCount +
            subscriptionsBundle.summary.overdueCount >
            0 ? (
            <span
              className={[
                "rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums",
                tab === "saas"
                  ? "bg-amber-400 text-slate-950"
                  : "bg-amber-100 text-amber-900",
              ].join(" ")}
            >
              H-7
            </span>
          ) : null}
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

      {/* Filter Bar (tersembunyi pada tab SaaS karena tab SaaS punya filter sendiri) */}
      {tab !== "saas" ? (
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div className="relative">
          <label htmlFor="assets-search" className="sr-only">
            Cari kode aset, nama aset, lokasi, PIC, atau nomor pinjaman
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
                ? "Cari kode ERP atau nama aset pool..."
                : tab === "inventory"
                  ? "Cari kode, nama aset, lokasi, atau PIC..."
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
          {categories.map((cat) => (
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
        ) : tab === "inventory" ? (
          canManageAssets ? (
            <Select
              aria-label="Filter tipe PIC inventaris"
              value={inventoryPicFilter}
              onChange={(e) =>
                setInventoryPicFilter(e.target.value as InventoryPicFilter)
              }
            >
              <option value="all">Semua Tipe PIC</option>
              <option value="employee">PIC Karyawan</option>
              <option value="department">PIC Divisi</option>
              <option value="unassigned">Di Gudang / Belum Ditugaskan</option>
            </Select>
          ) : isLead ? (
            <Select
              aria-label="Filter kepemilikan inventaris"
              value={inventoryPicFilter}
              onChange={(e) =>
                setInventoryPicFilter(e.target.value as InventoryPicFilter)
              }
            >
              <option value="all">Semua (Saya & Divisi)</option>
              <option value="employee">Inventaris di Tangan Saya</option>
              <option value="department">Aset Fasilitas Divisi Saya</option>
            </Select>
          ) : (
            <div className="flex items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700">
              Inventaris di Tangan Saya
            </div>
          )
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
      ) : null}

      {/* Tab Content */}
      {tab === "saas" ? (
        <SaasTabPanel
          actor={actor}
          initialBundle={subscriptionsBundle}
          departments={departments}
          employees={employees}
          todayIso={todayIso}
          onFeedback={(msg) => {
            setErrorBanner(null);
            setFeedbackBanner(msg);
          }}
          onError={(msg) => {
            setFeedbackBanner(null);
            setErrorBanner(msg);
          }}
        />
      ) : tab === "catalog" ? (
        <ResponsiveDataList
          items={filteredAssets}
          keyExtractor={(item) => item.id}
          emptyState={
            <EmptyState
              icon={<Package size={36} weight="regular" />}
              title="Belum ada aset yang cocok"
              description="Tambahkan aset baru atau ubah kata kunci/filter untuk melihat katalog lain."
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
                  cat?.dailyFineOverride ?? globalPolicy.defaultDailyFine;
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
                const loan = activeLoanByAssetId.get(item.id);
                const borrowerName =
                  item.currentBorrowerName ?? loan?.borrowerName ?? null;

                if (displayStatus === "terlambat") {
                  const preview = loan
                    ? calculateLoanFinePreview({
                        dateDue: loan.dateDue,
                        comparisonDate: todayIso,
                        policy: globalPolicy,
                        category: categoryMap.get(item.categoryId),
                      })
                    : null;
                  return (
                    <div className="space-y-1">
                      <StatusBadge domain="loan" status="terlambat" />
                      {borrowerName ? (
                        <p className="text-xs text-slate-600">
                          Oleh{" "}
                          <span className="font-medium text-slate-800">
                            {borrowerName}
                          </span>
                        </p>
                      ) : null}
                      {preview ? (
                        <p className="font-mono text-[11px] font-semibold tabular-nums text-red-700">
                          +{preview.rawOverdueDays} hari ·{" "}
                          {formatRupiah(preview.fineAmount)}
                        </p>
                      ) : null}
                    </div>
                  );
                }

                return (
                  <div className="space-y-1">
                    <StatusBadge domain="asset" status={displayStatus} />
                    {item.status === "dipinjam" && borrowerName ? (
                      <p className="text-xs text-slate-600">
                        Oleh{" "}
                        <span className="font-medium text-slate-800">
                          {borrowerName}
                        </span>
                      </p>
                    ) : null}
                  </div>
                );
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
                      <Button
                        size="sm"
                        onClick={() => {
                          setBorrowTarget(item);
                          setIsBorrowModalOpen(true);
                        }}
                      >
                        Pinjam
                      </Button>
                    ) : null}
                    {activeLoan &&
                    (canManageAssets || activeLoan.employeeId === actor.id) ? (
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
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setMaintenanceTarget(item)}
                    >
                      <Wrench size={16} weight="regular" aria-hidden="true" />
                      <span>Laporkan Rusak</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setChatterAsset(item)}
                    >
                      <ChatCircleText
                        size={16}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>{chatterEnabled ? "Detail & Chatter" : "Detail"}</span>
                    </Button>
                  </div>
                );
              },
            },
          ]}
          renderMobileCard={(item) => {
            const displayStatus = getCatalogDisplayStatus(item);
            const activeLoan = activeLoanByAssetId.get(item.id);
            const borrowerName =
              item.currentBorrowerName ?? activeLoan?.borrowerName ?? null;
            const cat = categoryMap.get(item.categoryId);
            const rate =
              cat?.dailyFineOverride ?? globalPolicy.defaultDailyFine;

            const showBorrowBtn = item.status === "tersedia";
            const showReturnBtn = Boolean(
              activeLoan &&
                (canManageAssets || activeLoan.employeeId === actor.id),
            );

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
                {item.status === "dipinjam" && borrowerName ? (
                  <p className="mt-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                    Dipinjam oleh <strong>{borrowerName}</strong>
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {showBorrowBtn ? (
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        setBorrowTarget(item);
                        setIsBorrowModalOpen(true);
                      }}
                    >
                      Pinjam Aset
                    </Button>
                  ) : null}
                  {showReturnBtn && activeLoan ? (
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
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setMaintenanceTarget(item)}
                  >
                    <Wrench size={16} weight="regular" aria-hidden="true" />
                    <span>Laporkan Rusak</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setChatterAsset(item)}
                  >
                    <ChatCircleText
                      size={16}
                      weight="regular"
                      aria-hidden="true"
                    />
                    <span>Detail & Chatter</span>
                  </Button>
                </div>
              </div>
            );
          }}
        />
      ) : tab === "inventory" ? (
        <ResponsiveDataList
          items={filteredInventoryAssets}
          keyExtractor={(item) => item.id}
          emptyState={
            <EmptyState
              icon={<MapPin size={36} weight="regular" />}
              title={
                canManageAssets
                  ? "Belum ada aset inventaris yang cocok"
                  : isLead
                    ? "Belum ada inventaris pribadi atau fasilitas divisi"
                    : "Belum ada inventaris permanen di tangan Anda"
              }
              description={
                canManageAssets
                  ? "Tambahkan aset bermode Inventaris Permanen atau ubah filter PIC/pencarian."
                  : "Aset kerja permanen yang ditugaskan oleh HR/GA akan tampil otomatis di sini."
              }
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
              header: "Nama Aset & Kategori",
              render: (item) => (
                <div>
                  <p className="font-semibold text-slate-900">{item.name}</p>
                  <p className="text-xs text-slate-600">{item.categoryName}</p>
                </div>
              ),
            },
            {
              key: "pic",
              header: "Penanggung Jawab (PIC)",
              render: (item) =>
                item.assignedEmployeeId ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-900">
                    <User size={14} weight="regular" aria-hidden="true" />
                    <span>
                      Karyawan: {item.assignedEmployeeName ?? "Terdaftar"}
                    </span>
                  </span>
                ) : item.ownerDepartmentId ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-900">
                    <Buildings size={14} weight="regular" aria-hidden="true" />
                    <span>
                      Divisi{" "}
                      {item.ownerDepartmentCode ?? item.ownerDepartmentName} ·
                      Lead: {item.departmentLeadName ?? "Belum ada"}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    <Warehouse size={14} weight="regular" aria-hidden="true" />
                    <span>Di Gudang / Belum Ditugaskan</span>
                  </span>
                ),
            },
            {
              key: "location",
              header: "Lokasi Fisik",
              render: (item) => (
                <div className="flex items-start gap-1.5 text-sm text-slate-800">
                  <MapPin
                    size={16}
                    weight="regular"
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-slate-500"
                  />
                  <div>
                    <p className="font-medium">
                      {item.location ?? "Belum dicatat"}
                    </p>
                    {item.status === "rusak" ? (
                      <div className="mt-1">
                        <StatusBadge domain="asset" status="rusak" />
                      </div>
                    ) : null}
                  </div>
                </div>
              ),
            },
            {
              key: "actions",
              header: "Aksi",
              align: "right",
              render: (item) => (
                <div className="flex flex-wrap justify-end gap-2">
                  {canManageAssets ? (
                    <Button
                      size="sm"
                      onClick={() => setAssignTarget(item)}
                    >
                      <ArrowsLeftRight
                        size={16}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>Serah Terima / Ubah PIC</span>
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
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setMaintenanceTarget(item)}
                  >
                    <Wrench size={16} weight="regular" aria-hidden="true" />
                    <span>Laporkan Rusak</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setChatterAsset(item)}
                  >
                    <ChatCircleText
                      size={16}
                      weight="regular"
                      aria-hidden="true"
                    />
                    <span>Detail & Chatter</span>
                  </Button>
                </div>
              ),
            },
          ]}
          renderMobileCard={(item) => {
            const accentClass =
              item.status === "rusak"
                ? "border-l-rose-700"
                : item.assignedEmployeeId
                  ? "border-l-teal-700"
                  : item.ownerDepartmentId
                    ? "border-l-sky-600"
                    : "border-l-slate-400";

            return (
              <div
                className={`rounded-lg border border-l-[3px] border-slate-200 bg-white p-4 ${accentClass}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-600">
                    {item.code}
                  </span>
                  {item.status === "rusak" ? (
                    <StatusBadge domain="asset" status="rusak" />
                  ) : (
                    <span className="inline-flex items-center rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-900">
                      Inventaris
                    </span>
                  )}
                </div>

                <p className="mt-1.5 text-base font-semibold text-slate-900">
                  {item.name}
                </p>
                <p className="text-xs text-slate-600">{item.categoryName}</p>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {item.assignedEmployeeId ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-900">
                      <User size={14} weight="regular" aria-hidden="true" />
                      <span>
                        Karyawan: {item.assignedEmployeeName ?? "Terdaftar"}
                      </span>
                    </span>
                  ) : item.ownerDepartmentId ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-900">
                      <Buildings
                        size={14}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>
                        Divisi{" "}
                        {item.ownerDepartmentCode ?? item.ownerDepartmentName} ·
                        Lead: {item.departmentLeadName ?? "Belum ada"}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      <Warehouse
                        size={14}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>Di Gudang / Belum Ditugaskan</span>
                    </span>
                  )}
                </div>

                <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-700">
                  <MapPin
                    size={14}
                    weight="regular"
                    aria-hidden="true"
                    className="shrink-0 text-slate-500"
                  />
                  <span>
                    Lokasi:{" "}
                    <strong>{item.location ?? "Belum dicatat"}</strong>
                  </span>
                </p>

                {item.conditionNote ? (
                  <p className="mt-1.5 text-xs text-slate-600">
                    {item.conditionNote}
                  </p>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {canManageAssets ? (
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => setAssignTarget(item)}
                    >
                      <ArrowsLeftRight
                        size={16}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>Serah Terima / PIC</span>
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
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setMaintenanceTarget(item)}
                  >
                    <Wrench size={16} weight="regular" aria-hidden="true" />
                    <span>Laporkan Rusak</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setChatterAsset(item)}
                  >
                    <ChatCircleText
                      size={16}
                      weight="regular"
                      aria-hidden="true"
                    />
                    <span>Detail & Chatter</span>
                  </Button>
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
                const displayStatus = isLoanOverdue(loan)
                  ? "terlambat"
                  : loan.status;
                const preview = isActive
                  ? calculateLoanFinePreview({
                      dateDue: loan.dateDue,
                      comparisonDate: todayIso,
                      policy: globalPolicy,
                      category: categoryMap.get(loan.categoryId),
                    })
                  : null;
                const fineAmount = isReturned
                  ? (loan.fineAmountSnapshot ?? 0)
                  : (preview?.fineAmount ?? 0);

                return (
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge domain="loan" status={displayStatus} />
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
                  (canManageAssets || loan.employeeId === actor.id) ? (
                    <Button size="sm" onClick={() => setReturnTarget(loan)}>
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
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setChatterLoan(loan)}
                  >
                    <ChatCircleText
                      size={16}
                      weight="regular"
                      aria-hidden="true"
                    />
                    <span>Detail & Chatter</span>
                  </Button>
                </div>
              ),
            },
          ]}
          renderMobileCard={(loan) => {
            const isReturned = loan.status === "dikembalikan";
            const isActive =
              loan.status === "dipinjam" || loan.status === "terlambat";
            const displayStatus = isLoanOverdue(loan)
              ? "terlambat"
              : loan.status;
            const preview = isActive
              ? calculateLoanFinePreview({
                  dateDue: loan.dateDue,
                  comparisonDate: todayIso,
                  policy: globalPolicy,
                  category: categoryMap.get(loan.categoryId),
                })
              : null;
            const fineAmount = isReturned
              ? (loan.fineAmountSnapshot ?? 0)
              : (preview?.fineAmount ?? 0);

            return (
              <div
                className={`rounded-lg border border-l-[3px] border-slate-200 bg-white p-4 ${LOAN_CARD_ACCENT[displayStatus] ?? "border-l-slate-400"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                    {loan.loanNo}
                  </span>
                  <StatusBadge domain="loan" status={displayStatus} />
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
                  {isActive &&
                  (canManageAssets || loan.employeeId === actor.id) ? (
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
                    className={
                      isActive &&
                      (canManageAssets || loan.employeeId === actor.id)
                        ? ""
                        : "flex-1"
                    }
                    onClick={() => setPrintTarget(loan)}
                  >
                    <Printer size={16} weight="regular" aria-hidden="true" />
                    <span>Preview Cetak A4</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setChatterLoan(loan)}
                  >
                    <ChatCircleText
                      size={16}
                      weight="regular"
                      aria-hidden="true"
                    />
                    <span>Detail & Chatter</span>
                  </Button>
                </div>
              </div>
            );
          }}
        />
      )}

      {/* Modals */}
      <BorrowAssetModal
        open={isBorrowModalOpen}
        onClose={() => {
          setIsBorrowModalOpen(false);
          setBorrowTarget(null);
        }}
        asset={borrowTarget}
        availableAssets={availableAssets}
        categories={categories}
        globalPolicy={globalPolicy}
        todayIso={todayIso}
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
          categories={categories}
          employees={employees}
          departments={departments}
          editing={editingAsset}
          onSaveAsset={handleSaveAsset}
        />
      ) : null}

      {canManageAssets ? (
        <AssignInventoryModal
          open={Boolean(assignTarget)}
          onClose={() => setAssignTarget(null)}
          asset={assignTarget}
          employees={employees}
          departments={departments}
          onSubmitAssign={handleAssignInventory}
        />
      ) : null}

      <ReportMaintenanceModal
        open={Boolean(maintenanceTarget)}
        onClose={() => setMaintenanceTarget(null)}
        asset={maintenanceTarget}
        category={
          maintenanceTarget
            ? (categoryMap.get(maintenanceTarget.categoryId) ?? null)
            : null
        }
        departments={departments}
        isSubmitting={isReportingMaintenance}
        onSubmitReport={handleReportMaintenance}
      />

      {/* Drawer Detail & Chatter Aset */}
      <Drawer
        open={Boolean(chatterAsset)}
        onClose={() => setChatterAsset(null)}
        title={chatterAsset?.name ?? "Detail Aset"}
        subtitle={chatterAsset?.categoryName}
        headerMeta={
          chatterAsset ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold tabular-nums text-teal-700">
                {chatterAsset.code}
              </span>
              {getCatalogDisplayStatus(chatterAsset) === "terlambat" ? (
                <StatusBadge domain="loan" status="terlambat" />
              ) : (
                <StatusBadge
                  domain="asset"
                  status={getCatalogDisplayStatus(chatterAsset)}
                />
              )}
            </div>
          ) : null
        }
        maxWidthClass="max-w-2xl"
      >
        {chatterAsset ? (
          <div className="space-y-5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <dt className="label-micro text-slate-500">Kode Aset ERP</dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                    {chatterAsset.code}
                  </dd>
                </div>
                <div>
                  <dt className="label-micro text-slate-500">Kategori</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {chatterAsset.categoryName}
                  </dd>
                </div>
                <div>
                  <dt className="label-micro text-slate-500">Mode Aset</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {chatterAsset.allocationMode === "inventaris"
                      ? "Inventaris Permanen"
                      : "Peminjaman Pool"}
                  </dd>
                </div>
                <div>
                  <dt className="label-micro text-slate-500">Lokasi Fisik</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {chatterAsset.location ?? "Belum dicatat"}
                  </dd>
                </div>
                {chatterAsset.allocationMode === "inventaris" ? (
                  <>
                    <div>
                      <dt className="label-micro text-slate-500">
                        Penanggung Jawab (PIC)
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {chatterAsset.assignedEmployeeId
                          ? `Karyawan: ${chatterAsset.assignedEmployeeName ?? "-"}`
                          : chatterAsset.ownerDepartmentId
                            ? `Divisi ${chatterAsset.ownerDepartmentCode ?? chatterAsset.ownerDepartmentName} · Lead: ${chatterAsset.departmentLeadName ?? "Belum ada"}`
                            : "Di Gudang / Belum Ditugaskan"}
                      </dd>
                    </div>
                    <div>
                      <dt className="label-micro text-slate-500">
                        Tanggal Serah Terima
                      </dt>
                      <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                        {chatterAsset.assignedAt
                          ? formatDateWib(chatterAsset.assignedAt.slice(0, 10))
                          : "-"}
                      </dd>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <dt className="label-micro text-slate-500">
                        Tarif Denda Keterlambatan
                      </dt>
                      <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                        {formatRupiah(
                          categoryMap.get(chatterAsset.categoryId)
                            ?.dailyFineOverride ??
                            globalPolicy.defaultDailyFine,
                        )}
                        /hari
                      </dd>
                    </div>
                    <div>
                      <dt className="label-micro text-slate-500">
                        Peminjam Aktif Saat Ini
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {chatterAsset.currentBorrowerName ??
                          activeLoanByAssetId.get(chatterAsset.id)
                            ?.borrowerName ??
                          "Tidak sedang dipinjam"}
                      </dd>
                    </div>
                  </>
                )}
                <div className="sm:col-span-2">
                  <dt className="label-micro text-slate-500">
                    Catatan Kondisi Fisik
                  </dt>
                  <dd className="mt-0.5 text-slate-800">
                    {chatterAsset.conditionNote ??
                      "Tidak ada catatan kondisi khusus."}
                  </dd>
                </div>
              </dl>
            </div>

            <RecordChatter
              entityType="asset"
              entityId={chatterAsset.id}
              actorRole={actor.role}
            />
          </div>
        ) : null}
      </Drawer>

      {/* Drawer Detail & Chatter Pinjaman Aset */}
      <Drawer
        open={Boolean(chatterLoan)}
        onClose={() => setChatterLoan(null)}
        title={chatterLoan ? chatterLoan.assetName : "Detail Peminjaman"}
        subtitle={
          chatterLoan
            ? `${chatterLoan.assetCode} · Peminjam: ${chatterLoan.borrowerName} (${chatterLoan.borrowerNik})`
            : undefined
        }
        headerMeta={
          chatterLoan ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold tabular-nums text-teal-700">
                {chatterLoan.loanNo}
              </span>
              <StatusBadge
                domain="loan"
                status={
                  isLoanOverdue(chatterLoan) ? "terlambat" : chatterLoan.status
                }
              />
            </div>
          ) : null
        }
        maxWidthClass="max-w-2xl"
      >
        {chatterLoan ? (
          <div className="space-y-5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <dt className="label-micro text-slate-500">
                    Tanggal Pinjam
                  </dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                    {formatDateWib(chatterLoan.dateBorrow)}
                  </dd>
                </div>
                <div>
                  <dt className="label-micro text-slate-500">Jatuh Tempo</dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                    {formatDateWib(chatterLoan.dateDue)}
                  </dd>
                </div>
                <div>
                  <dt className="label-micro text-slate-500">
                    Tanggal Dikembalikan
                  </dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                    {chatterLoan.dateReturn
                      ? formatDateWib(chatterLoan.dateReturn)
                      : "Belum dikembalikan"}
                  </dd>
                </div>
                <div>
                  <dt className="label-micro text-slate-500">
                    Dikonfirmasi Oleh
                  </dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {chatterLoan.confirmedByName ?? "Menunggu konfirmasi GA"}
                  </dd>
                </div>
                {chatterLoan.notes ? (
                  <div className="sm:col-span-2">
                    <dt className="label-micro text-slate-500">
                      Keperluan / Catatan Pinjaman
                    </dt>
                    <dd className="mt-0.5 text-slate-800">
                      {chatterLoan.notes}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <RecordChatter
              entityType="asset_loan"
              entityId={chatterLoan.id}
              actorRole={actor.role}
            />
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}