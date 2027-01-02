"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BellRinging,
  CheckCircle,
  CloudCheck,
  EnvelopeSimple,
  Key,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  UsersThree,
  Warning,
} from "@phosphor-icons/react/ssr";
import { isDemoMode } from "@/shared/lib/demo";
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
} from "@/shared/ui";
import type {
  ApproverOption,
  DepartmentOption,
} from "@/features/employees/types";
import {
  assignSubscriptionSeatAction,
  createSubscriptionAction,
  revokeSubscriptionSeatAction,
  updateSubscriptionAction,
} from "@/features/subscriptions/actions";
import { ManageSeatsModal } from "@/features/subscriptions/components/manage-seats-modal";
import {
  SubscriptionFormModal,
  type SubscriptionFormPayload,
} from "@/features/subscriptions/components/subscription-form-modal";
import {
  getSubscriptionRenewalStatus,
  normalizeMonthlyCostIdr,
} from "@/features/subscriptions/helpers";
import type {
  SoftwareSubscriptionRecord,
  SubscriptionBillingCycle,
  SubscriptionStatus,
  SubscriptionsWorkspaceBundle,
} from "@/features/subscriptions/types";

const BILLING_CYCLE_LABELS: Record<SubscriptionBillingCycle, string> = {
  monthly: "Bulanan",
  quarterly: "Kuartalan",
  yearly: "Tahunan",
};

const SUB_STATUS_BADGE: Record<
  SubscriptionStatus,
  { label: string; className: string }
> = {
  active: {
    label: "Aktif",
    className: "border-emerald-300 bg-emerald-100 text-emerald-800",
  },
  paused: {
    label: "Dijeda",
    className: "border-amber-400 bg-amber-100 text-amber-900",
  },
  cancelled: {
    label: "Dihentikan",
    className: "border-slate-300 bg-slate-100 text-slate-600",
  },
};

export interface SaasTabPanelProps {
  actor: ActiveEmployeeSession;
  initialBundle: SubscriptionsWorkspaceBundle;
  departments: readonly DepartmentOption[];
  employees: readonly ApproverOption[];
  todayIso: string;
  onFeedback: (message: string) => void;
  onError: (message: string) => void;
}

export function SaasTabPanel({
  actor,
  initialBundle,
  departments,
  employees,
  todayIso,
  onFeedback,
  onError,
}: SaasTabPanelProps) {
  const router = useRouter();
  const [subscriptions, setSubscriptions] = useState<
    SoftwareSubscriptionRecord[]
  >(initialBundle.subscriptions);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | SubscriptionStatus>(
    "all",
  );
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSub, setEditingSub] =
    useState<SoftwareSubscriptionRecord | null>(null);
  const [seatTargetId, setSeatTargetId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setSubscriptions(initialBundle.subscriptions);
  }, [initialBundle.subscriptions]);

  const canManage = initialBundle.accessMode === "manage";
  const isSelfOnly = initialBundle.accessMode === "self";
  const isLeadReadonly = initialBundle.accessMode === "department_readonly";

  const seatTarget = useMemo(
    () => subscriptions.find((s) => s.id === seatTargetId) ?? null,
    [subscriptions, seatTargetId],
  );

  const summary = useMemo(() => {
    if (isSelfOnly) return null;
    const activeSubs = subscriptions.filter((s) => s.status === "active");
    return {
      activeSubscriptionsCount: activeSubs.length,
      usedSeatsCount: activeSubs.reduce((sum, s) => sum + s.activeSeatsCount, 0),
      totalSeatsCount: activeSubs.reduce((sum, s) => sum + s.totalSeats, 0),
      estimatedMonthlyCostIdr: activeSubs.reduce(
        (sum, s) => sum + s.monthlyCostEstimate,
        0,
      ),
      dueSoonCount: activeSubs.filter((s) => s.renewalStatus.isDueSoon).length,
      overdueCount: activeSubs.filter((s) => s.renewalStatus.isOverdue).length,
    };
  }, [isSelfOnly, subscriptions]);

  const dueReminderSubs = useMemo(
    () =>
      subscriptions.filter(
        (s) =>
          s.status === "active" &&
          (s.renewalStatus.isDueSoon || s.renewalStatus.isOverdue),
      ),
    [subscriptions],
  );

  const filteredSubscriptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscriptions.filter((sub) => {
      if (statusFilter !== "all" && sub.status !== statusFilter) {
        return false;
      }
      if (q) {
        const hay =
          `${sub.name} ${sub.vendor} ${sub.category} ${sub.ownerDepartmentCode} ${sub.ownerDepartmentName} ${sub.picEmployeeName ?? ""}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [subscriptions, search, statusFilter]);

  async function handleSaveSubscription(payload: SubscriptionFormPayload) {
    setIsSubmitting(true);
    try {
      const res = payload.id
        ? await updateSubscriptionAction(payload)
        : await createSubscriptionAction(payload);
      if (!res.ok) {
        onError(res.error);
        return;
      }
      onFeedback(res.message);
      setIsFormOpen(false);
      setEditingSub(null);

      if (isDemoMode()) {
        const now = new Date();
        const nowIso = now.toISOString();
        const dept = departments.find((d) => d.id === payload.ownerDepartmentId);
        const pic = payload.picEmployeeId
          ? employees.find((e) => e.id === payload.picEmployeeId)
          : null;
        const monthlyEst = normalizeMonthlyCostIdr(
          payload.costPerCycle,
          payload.billingCycle,
        );
        const renewalStatus = getSubscriptionRenewalStatus(
          payload.renewalDate,
          now,
          payload.status,
        );

        if (payload.id) {
          setSubscriptions((prev) =>
            prev.map((s) =>
              s.id === payload.id
                ? {
                    ...s,
                    name: payload.name,
                    vendor: payload.vendor,
                    category: payload.category,
                    billingCycle: payload.billingCycle,
                    costPerCycle: payload.costPerCycle,
                    monthlyCostEstimate: monthlyEst,
                    currency: payload.currency,
                    totalSeats: payload.totalSeats,
                    renewalDate: payload.renewalDate,
                    renewalStatus,
                    ownerDepartmentId: payload.ownerDepartmentId,
                    ownerDepartmentCode: dept?.code ?? s.ownerDepartmentCode,
                    ownerDepartmentName: dept?.name ?? s.ownerDepartmentName,
                    picEmployeeId: payload.picEmployeeId,
                    picEmployeeName: pic?.fullName ?? null,
                    status: payload.status,
                    notes: payload.notes,
                    updatedAt: nowIso,
                  }
                : s,
            ),
          );
        } else {
          const created: SoftwareSubscriptionRecord = {
            id: `00000000-0000-4000-8000-${String(Date.now()).slice(-12)}`,
            name: payload.name,
            vendor: payload.vendor,
            category: payload.category,
            billingCycle: payload.billingCycle,
            costPerCycle: payload.costPerCycle,
            monthlyCostEstimate: monthlyEst,
            currency: payload.currency,
            totalSeats: payload.totalSeats,
            activeSeatsCount: 0,
            renewalDate: payload.renewalDate,
            renewalStatus,
            ownerDepartmentId: payload.ownerDepartmentId,
            ownerDepartmentCode: dept?.code ?? "-",
            ownerDepartmentName: dept?.name ?? "-",
            picEmployeeId: payload.picEmployeeId,
            picEmployeeName: pic?.fullName ?? null,
            status: payload.status,
            notes: payload.notes,
            seats: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          setSubscriptions((prev) => [created, ...prev]);
        }
        return;
      }

      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleAssignSeat(payload: {
    subscriptionId: string;
    employeeId: string;
    accountEmail: string | null;
    notes: string | null;
  }) {
    setIsSubmitting(true);
    try {
      const res = await assignSubscriptionSeatAction(payload);
      if (!res.ok) {
        onError(res.error);
        return;
      }
      onFeedback(res.message);

      if (isDemoMode()) {
        const emp = employees.find((e) => e.id === payload.employeeId);
        const nowIso = new Date().toISOString();
        setSubscriptions((prev) =>
          prev.map((sub) => {
            if (sub.id !== payload.subscriptionId) return sub;
            const nextSeat = {
              id: `00000000-0000-4000-8000-${String(Date.now()).slice(-12)}`,
              subscriptionId: sub.id,
              employeeId: payload.employeeId,
              employeeNik: emp?.nik ?? "-",
              employeeName: emp?.fullName ?? "Karyawan",
              employeeDepartmentCode: "-",
              employeeDepartmentName: emp?.departmentName ?? "-",
              accountEmail: payload.accountEmail,
              status: "active" as const,
              assignedAt: nowIso,
              revokedAt: null,
              revokedByName: null,
              notes: payload.notes,
            };
            const nextSeats = [nextSeat, ...sub.seats];
            return {
              ...sub,
              seats: nextSeats,
              activeSeatsCount: nextSeats.filter((s) => s.status === "active")
                .length,
            };
          }),
        );
        return;
      }

      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRevokeSeat(payload: {
    subscriptionId: string;
    seatId: string;
    notes: string | null;
  }) {
    setIsSubmitting(true);
    try {
      const res = await revokeSubscriptionSeatAction({
        seatId: payload.seatId,
        notes: payload.notes,
      });
      if (!res.ok) {
        onError(res.error);
        return;
      }
      onFeedback(res.message);

      if (isDemoMode()) {
        const nowIso = new Date().toISOString();
        setSubscriptions((prev) =>
          prev.map((sub) => {
            if (sub.id !== payload.subscriptionId) return sub;
            const nextSeats = sub.seats.map((seat) =>
              seat.id === payload.seatId
                ? {
                    ...seat,
                    status: "revoked" as const,
                    revokedAt: nowIso,
                    revokedByName: actor.fullName,
                  }
                : seat,
            );
            return {
              ...sub,
              seats: nextSeats,
              activeSeatsCount: nextSeats.filter((s) => s.status === "active")
                .length,
            };
          }),
        );
        return;
      }

      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  // =========================================================================
  // Tampilan khusus `employee`: "Lisensi SaaS Aktif Saya" (ZERO biaya / seat lain)
  // =========================================================================
  if (isSelfOnly) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3">
          <div className="flex items-center gap-2">
            <Key
              size={20}
              weight="regular"
              aria-hidden="true"
              className="text-teal-700"
            />
            <div>
              <h2 className="font-heading text-base font-semibold text-slate-900">
                Lisensi SaaS Aktif Saya
              </h2>
              <p className="text-xs text-slate-600">
                Daftar akun perangkat lunak perusahaan yang aktif atas nama Anda.
              </p>
            </div>
          </div>
          <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-emerald-900">
            {initialBundle.mySeats.length} lisensi aktif
          </span>
        </div>

        {initialBundle.mySeats.length === 0 ? (
          <EmptyState
            icon={<CloudCheck size={36} weight="regular" />}
            title="Belum ada lisensi SaaS aktif"
            description="Jika Anda membutuhkan akses email kerja, Figma, GitHub, atau aplikasi operasional lainnya, ajukan melalui tiket ke divisi IT."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {initialBundle.mySeats.map((seat) => (
              <div
                key={seat.seatId}
                className="rounded-lg border border-l-[3px] border-slate-200 border-l-teal-700 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {seat.vendor}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                    <CheckCircle
                      size={13}
                      weight="regular"
                      aria-hidden="true"
                    />
                    <span>Aktif</span>
                  </span>
                </div>
                <p className="mt-1.5 text-base font-semibold text-slate-900">
                  {seat.subscriptionName}
                </p>
                <p className="text-xs text-slate-600">{seat.category}</p>
                <div className="mt-3 space-y-1 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs">
                  <p className="flex items-center gap-1.5 font-mono text-slate-800">
                    <EnvelopeSimple
                      size={14}
                      weight="regular"
                      aria-hidden="true"
                      className="shrink-0 text-teal-700"
                    />
                    <span className="truncate">
                      {seat.accountEmail ?? "Akun terhubung ke NIK/profil"}
                    </span>
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    Aktif sejak {formatDateWib(seat.assignedAt.slice(0, 10))}
                  </p>
                </div>
                {seat.notes ? (
                  <p className="mt-2 text-xs text-slate-600">{seat.notes}</p>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // Tampilan `admin` / `hr_ga` (Full CRUD) & `lead` (Read-Only Divisi)
  // =========================================================================
  return (
    <div className="space-y-4">
      {/* KPI Ringkasan SaaS */}
      {summary ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="border-l-[3px] border-l-teal-700">
            <CardBody>
              <p className="label-micro text-slate-600">Langganan Aktif</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-teal-800">
                {summary.activeSubscriptionsCount}
              </p>
              <p className="text-xs text-slate-600">
                {isLeadReadonly ? "Milik divisi Anda" : "Paket SaaS korporat"}
              </p>
            </CardBody>
          </Card>

          <Card className="border-l-[3px] border-l-sky-600">
            <CardBody>
              <p className="label-micro text-slate-600">Seat Terpakai</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-sky-900">
                {summary.usedSeatsCount}
                <span className="text-sm font-semibold text-slate-500">
                  /{summary.totalSeatsCount}
                </span>
              </p>
              <p className="text-xs text-slate-600">Kuota lisensi aktif</p>
            </CardBody>
          </Card>

          <Card className="border-l-[3px] border-l-emerald-700">
            <CardBody>
              <p className="label-micro text-slate-600">Est. Biaya / Bulan</p>
              <p className="mt-1.5 font-mono text-lg font-bold tabular-nums text-slate-900 sm:text-xl">
                {formatRupiah(summary.estimatedMonthlyCostIdr)}
              </p>
              <p className="text-xs text-slate-600">
                Normalisasi bulanan (IDR)
              </p>
            </CardBody>
          </Card>

          <Card className="border-l-[3px] border-l-amber-600">
            <CardBody>
              <p className="label-micro text-slate-600">Reminder H-7</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-800">
                {summary.dueSoonCount + summary.overdueCount}
              </p>
              <p className="text-xs text-slate-600">
                {summary.overdueCount > 0
                  ? `${summary.overdueCount} lewat jatuh tempo`
                  : "Jatuh tempo <= 7 hari"}
              </p>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {/* Banner Reminder H-7 / Overdue */}
      {dueReminderSubs.length > 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-start gap-3 rounded-lg border border-l-[3px] border-amber-400 border-l-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <BellRinging
            size={20}
            weight="regular"
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-amber-700"
          />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              Pengingat Perpanjangan Tagihan SaaS (H-7)
            </p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {dueReminderSubs.map((sub) => (
                <span
                  key={sub.id}
                  className={[
                    "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold",
                    sub.renewalStatus.isOverdue
                      ? "border-red-400 bg-red-100 text-red-900"
                      : "border-amber-500 bg-white text-amber-950",
                  ].join(" ")}
                >
                  <Warning size={13} weight="regular" aria-hidden="true" />
                  <span>{sub.name}</span>
                  <span className="font-mono tabular-nums">
                    ({sub.renewalStatus.badgeLabel} ·{" "}
                    {formatDateWib(sub.renewalDate)})
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* Filter & Action Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="relative">
            <label htmlFor="saas-search" className="sr-only">
              Cari aplikasi SaaS, vendor, kategori, atau divisi
            </label>
            <MagnifyingGlass
              size={18}
              weight="regular"
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <Input
              id="saas-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari aplikasi, vendor, atau divisi..."
              className="pl-10"
            />
          </div>

          <Select
            aria-label="Filter status langganan SaaS"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | SubscriptionStatus)
            }
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="paused">Dijeda</option>
            <option value="cancelled">Dihentikan</option>
          </Select>
        </div>

        {canManage ? (
          <Button
            onClick={() => {
              setEditingSub(null);
              setIsFormOpen(true);
            }}
          >
            <Plus size={18} weight="regular" aria-hidden="true" />
            <span>Tambah Langganan</span>
          </Button>
        ) : (
          <span className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700">
            Mode Pantau Divisi (Read-Only)
          </span>
        )}
      </div>

      {/* Daftar Langganan SaaS */}
      <ResponsiveDataList
        items={filteredSubscriptions}
        keyExtractor={(sub) => sub.id}
        emptyState={
          <EmptyState
            icon={<CloudCheck size={36} weight="regular" />}
            title="Belum ada langganan SaaS yang cocok"
            description={
              canManage
                ? "Tambahkan langganan perangkat lunak perusahaan untuk memantau biaya bulanan, seat, dan jatuh tempo H-7."
                : "Belum ada langganan SaaS yang terdaftar di bawah divisi Anda."
            }
          />
        }
        columns={[
          {
            key: "app",
            header: "Aplikasi & Vendor",
            render: (sub) => (
              <div>
                <p className="font-semibold text-slate-900">{sub.name}</p>
                <p className="text-xs text-slate-600">
                  {sub.vendor} · {sub.category}
                </p>
              </div>
            ),
          },
          {
            key: "owner",
            header: "Divisi & PIC",
            render: (sub) => (
              <div>
                <p className="font-medium text-slate-900">
                  {sub.ownerDepartmentCode} — {sub.ownerDepartmentName}
                </p>
                <p className="text-xs text-slate-600">
                  PIC: {sub.picEmployeeName ?? "Belum ditetapkan"}
                </p>
              </div>
            ),
          },
          {
            key: "seats",
            header: "Seat",
            align: "right",
            render: (sub) => {
              const full = sub.activeSeatsCount >= sub.totalSeats;
              return (
                <span
                  className={[
                    "inline-flex rounded border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums",
                    full
                      ? "border-red-300 bg-red-50 text-red-800"
                      : "border-teal-300 bg-teal-50 text-teal-900",
                  ].join(" ")}
                >
                  {sub.activeSeatsCount}/{sub.totalSeats}
                </span>
              );
            },
          },
          {
            key: "cost",
            header: "Biaya & Siklus",
            align: "right",
            render: (sub) => (
              <div className="text-right">
                <p className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                  {formatRupiah(sub.costPerCycle)}
                </p>
                <p className="font-mono text-[11px] tabular-nums text-slate-600">
                  {BILLING_CYCLE_LABELS[sub.billingCycle]} · ~
                  {formatRupiah(sub.monthlyCostEstimate)}/bln
                </p>
              </div>
            ),
          },
          {
            key: "renewal",
            header: "Jatuh Tempo & Status",
            render: (sub) => (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${SUB_STATUS_BADGE[sub.status].className}`}
                  >
                    {SUB_STATUS_BADGE[sub.status].label}
                  </span>
                  {sub.renewalStatus.badgeLabel ? (
                    <span
                      className={[
                        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums",
                        sub.renewalStatus.isOverdue
                          ? "border-red-700 bg-red-700 text-white"
                          : "border-amber-500 bg-amber-100 text-amber-950",
                      ].join(" ")}
                    >
                      <Warning size={12} weight="regular" aria-hidden="true" />
                      {sub.renewalStatus.badgeLabel}
                    </span>
                  ) : null}
                </div>
                <p className="font-mono text-xs tabular-nums text-slate-700">
                  {formatDateWib(sub.renewalDate)}
                </p>
              </div>
            ),
          },
          ...(canManage
            ? [
                {
                  key: "actions",
                  header: "Aksi",
                  align: "right" as const,
                  render: (sub: SoftwareSubscriptionRecord) => (
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        size="sm"
                        onClick={() => setSeatTargetId(sub.id)}
                      >
                        <UsersThree
                          size={16}
                          weight="regular"
                          aria-hidden="true"
                        />
                        <span>Kelola Seat</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingSub(sub);
                          setIsFormOpen(true);
                        }}
                      >
                        <PencilSimple
                          size={16}
                          weight="regular"
                          aria-hidden="true"
                        />
                        <span>Edit</span>
                      </Button>
                    </div>
                  ),
                },
              ]
            : []),
        ]}
        renderMobileCard={(sub) => {
          const accent = sub.renewalStatus.isOverdue
            ? "border-l-red-700"
            : sub.renewalStatus.isDueSoon
              ? "border-l-amber-600"
              : sub.status === "active"
                ? "border-l-teal-700"
                : "border-l-slate-400";
          return (
            <div
              className={`rounded-lg border border-l-[3px] border-slate-200 bg-white p-4 ${accent}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {sub.vendor}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${SUB_STATUS_BADGE[sub.status].className}`}
                  >
                    {SUB_STATUS_BADGE[sub.status].label}
                  </span>
                  {sub.renewalStatus.badgeLabel ? (
                    <span
                      className={[
                        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums",
                        sub.renewalStatus.isOverdue
                          ? "border-red-700 bg-red-700 text-white"
                          : "border-amber-500 bg-amber-100 text-amber-950",
                      ].join(" ")}
                    >
                      {sub.renewalStatus.badgeLabel}
                    </span>
                  ) : null}
                </div>
              </div>

              <p className="mt-1.5 text-base font-semibold text-slate-900">
                {sub.name}
              </p>
              <p className="text-xs text-slate-600">
                {sub.category} · Divisi {sub.ownerDepartmentCode}
              </p>

              <dl className="mt-3 grid grid-cols-2 gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs">
                <div>
                  <dt className="text-slate-500">Biaya ({BILLING_CYCLE_LABELS[sub.billingCycle]})</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatRupiah(sub.costPerCycle)}
                  </dd>
                  <dd className="font-mono text-[11px] tabular-nums text-slate-600">
                    ~{formatRupiah(sub.monthlyCostEstimate)}/bln
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Seat & Renewal</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-900">
                    {sub.activeSeatsCount}/{sub.totalSeats} seat
                  </dd>
                  <dd className="font-mono text-[11px] tabular-nums text-slate-600">
                    {formatDateWib(sub.renewalDate)}
                  </dd>
                </div>
              </dl>

              {canManage ? (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => setSeatTargetId(sub.id)}
                  >
                    <UsersThree size={16} weight="regular" aria-hidden="true" />
                    <span>Kelola Seat</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditingSub(sub);
                      setIsFormOpen(true);
                    }}
                  >
                    <PencilSimple
                      size={16}
                      weight="regular"
                      aria-hidden="true"
                    />
                    <span>Edit</span>
                  </Button>
                </div>
              ) : null}
            </div>
          );
        }}
      />

      {/* Seksi khusus Lead: Daftar Seat Aktif Tim Divisi */}
      {isLeadReadonly ? (
        <Card>
          <CardBody className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-heading text-base font-semibold text-slate-900">
                  Daftar Seat SaaS Aktif Tim Divisi
                </h3>
                <p className="text-xs text-slate-600">
                  Seluruh akun aplikasi aktif milik anggota divisi Anda (read-only).
                </p>
              </div>
              <span className="font-mono text-xs font-semibold tabular-nums text-teal-800">
                {initialBundle.departmentTeamSeats.length} seat aktif
              </span>
            </div>

            {initialBundle.departmentTeamSeats.length === 0 ? (
              <p className="text-sm text-slate-600">
                Belum ada seat SaaS aktif yang tercatat pada anggota divisi Anda.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {initialBundle.departmentTeamSeats.map((seat) => (
                  <div
                    key={seat.seatId}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <p className="font-semibold text-slate-900">
                      {seat.employeeName}{" "}
                      <span className="font-mono font-normal text-slate-500">
                        ({seat.employeeNik})
                      </span>
                    </p>
                    <p className="mt-1 font-medium text-teal-900">
                      {seat.subscriptionName}{" "}
                      <span className="text-slate-500">· {seat.vendor}</span>
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-600">
                      {seat.accountEmail ?? "Email belum dicatat"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}

      {/* Modals untuk Admin / HR-GA */}
      {canManage ? (
        <>
          <SubscriptionFormModal
            open={isFormOpen}
            onClose={() => {
              setIsFormOpen(false);
              setEditingSub(null);
            }}
            editing={editingSub}
            departments={departments}
            employees={employees}
            todayIso={todayIso}
            isSubmitting={isSubmitting}
            onSaveSubscription={handleSaveSubscription}
          />

          <ManageSeatsModal
            open={Boolean(seatTarget)}
            onClose={() => setSeatTargetId(null)}
            subscription={seatTarget}
            employees={employees}
            isBusy={isSubmitting}
            onAssignSeat={handleAssignSeat}
            onRevokeSeat={handleRevokeSeat}
          />
        </>
      ) : null}
    </div>
  );
}
