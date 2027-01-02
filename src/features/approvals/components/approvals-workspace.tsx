"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowCircleUpRight,
  ChatCircleText,
  Check,
  CheckCircle,
  CheckSquareOffset,
  ClockCounterClockwise,
  MagnifyingGlass,
  Paperclip,
  Plus,
  UserSwitch,
  WarningCircle,
  X,
} from "@phosphor-icons/react/ssr";
import { isDemoMode } from "@/shared/lib/demo";
import { formatDateTimeWib, formatDateWib } from "@/shared/lib/format";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import {
  Button,
  Drawer,
  EmptyState,
  Input,
  ResponsiveDataList,
  Select,
  StatusBadge,
} from "@/shared/ui";
import { RecordChatter } from "@/features/chatter/components/record-chatter";
import {
  approveHrRequestAction,
  createApproverDelegationAction,
  rejectHrRequestAction,
  revokeApproverDelegationAction,
} from "@/features/approvals/actions";
import { DelegationModal } from "@/features/approvals/components/delegation-modal";
import { RejectRequestModal } from "@/features/approvals/components/reject-request-modal";
import type {
  ApprovalQueueItem,
  ApprovalQueueTab,
  ApproverDelegationRecord,
  DelegateCandidate,
} from "@/features/approvals/types";
import { REQUEST_TYPE_LABELS } from "@/features/requests/mock-data";
import type { RequestStatus, RequestType } from "@/features/requests/types";

function getApprovalCardAccent(item: ApprovalQueueItem): string {
  if (item.escalatedFromLead && item.status === "pending_hr") {
    return "border-l-orange-600";
  }
  if (item.status === "waiting_lead") {
    return item.isNearDeadline ? "border-l-amber-600" : "border-l-amber-500";
  }
  if (item.status === "pending_hr") {
    return "border-l-sky-600";
  }
  if (item.status === "approved") {
    return "border-l-emerald-700";
  }
  return "border-l-red-700";
}

export function ApprovalsWorkspace({
  actor,
  initialItems,
  initialDelegations,
  delegateCandidates,
  departments,
}: {
  actor: ActiveEmployeeSession;
  initialItems: ApprovalQueueItem[];
  initialDelegations: ApproverDelegationRecord[];
  delegateCandidates: DelegateCandidate[];
  departments: Array<{ code: string; name: string }>;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<ApprovalQueueTab>("need_action");
  const [items, setItems] = useState<ApprovalQueueItem[]>(initialItems);
  const [delegations, setDelegations] =
    useState<ApproverDelegationRecord[]>(initialDelegations);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<RequestType | "all">("all");
  const [deptFilter, setDeptFilter] = useState("all");

  const [rejectTarget, setRejectTarget] = useState<ApprovalQueueItem | null>(
    null,
  );
  const [detailTarget, setDetailTarget] = useState<ApprovalQueueItem | null>(
    null,
  );
  const [isDelegationOpen, setIsDelegationOpen] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  useEffect(() => {
    setDelegations(initialDelegations);
  }, [initialDelegations]);

  function canActorDecide(item: ApprovalQueueItem): boolean {
    const isHrOrAdmin = actor.role === "hr_ga" || actor.role === "admin";
    if (item.status === "waiting_lead") {
      return actor.role === "lead" || isHrOrAdmin;
    }
    if (item.status === "pending_hr") {
      return isHrOrAdmin;
    }
    return false;
  }

  const tabCounts = useMemo(
    () => ({
      need_action: items.filter(
        (item) =>
          (item.status === "waiting_lead" || item.status === "pending_hr") &&
          !item.escalatedFromLead,
      ).length,
      escalated_hr: items.filter(
        (item) => item.escalatedFromLead && item.status === "pending_hr",
      ).length,
      history: items.filter(
        (item) => item.status === "approved" || item.status === "rejected",
      ).length,
      delegations: delegations.filter((d) => d.isActive).length,
    }),
    [items, delegations],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (tab === "need_action") {
        const isRegularPending =
          (item.status === "waiting_lead" || item.status === "pending_hr") &&
          !item.escalatedFromLead;
        if (!isRegularPending) return false;
      } else if (tab === "escalated_hr") {
        if (!(item.escalatedFromLead && item.status === "pending_hr")) {
          return false;
        }
      } else if (tab === "history") {
        if (item.status !== "approved" && item.status !== "rejected") {
          return false;
        }
      }

      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (deptFilter !== "all" && item.departmentCode !== deptFilter) {
        return false;
      }
      if (q) {
        const hay = `${item.requestNo} ${item.requesterName} ${item.requesterNik} ${item.summaryTitle} ${item.departmentName}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [items, tab, search, typeFilter, deptFilter]);

  const activeDelegation =
    delegations.find((d) => d.isActive && d.leadId === actor.id) ??
    delegations.find((d) => d.isActive) ??
    null;

  async function handleApprove(item: ApprovalQueueItem) {
    setErrorBanner(null);
    setFeedbackBanner(null);

    const result = await approveHrRequestAction({ requestId: item.id });
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }

    setFeedbackBanner(
      result.message ??
        (result.data.status === "pending_hr"
          ? `${result.data.requestNo} disetujui tahap 1 dan diteruskan ke antrean HR.`
          : `${result.data.requestNo} disetujui final.`),
    );
    if (isDemoMode()) {
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? {
                ...row,
                status: result.data.status as RequestStatus,
                lastDecisionBy: actor.fullName,
                lastDecisionAt: nowIso,
              }
            : row,
        ),
      );
      return;
    }
    router.refresh();
  }

  async function handleConfirmReject(requestId: string, reason: string) {
    setErrorBanner(null);
    setFeedbackBanner(null);

    const result = await rejectHrRequestAction({ requestId, reason });
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }

    setRejectTarget(null);
    setFeedbackBanner(
      result.message ??
        `${result.data.requestNo} ditolak dengan alasan tercatat.`,
    );
    if (isDemoMode()) {
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((row) =>
          row.id === requestId
            ? {
                ...row,
                status: "rejected",
                rejectReason: reason,
                lastDecisionBy: actor.fullName,
                lastDecisionAt: nowIso,
                lastDecisionNote: reason,
              }
            : row,
        ),
      );
      return;
    }
    router.refresh();
  }

  async function handleCreateDelegation(payload: {
    delegateId: string;
    startDate: string;
    endDate: string;
    reason?: string;
  }) {
    setErrorBanner(null);
    setFeedbackBanner(null);

    const result = await createApproverDelegationAction(payload);
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }

    setFeedbackBanner(
      result.message ??
        `Delegasi approver kepada ${result.data.delegateName} (${result.data.delegateNik}) aktif sampai ${formatDateWib(payload.endDate)}.`,
    );
    if (isDemoMode()) {
      const candidate = delegateCandidates.find(
        (c) => c.id === payload.delegateId,
      );
      const simulated: ApproverDelegationRecord = {
        id: result.data.id,
        leadId: actor.id,
        leadNik: actor.nik,
        leadName: actor.fullName,
        delegateId: payload.delegateId,
        delegateNik: result.data.delegateNik,
        delegateName: result.data.delegateName,
        departmentName: candidate
          ? `${candidate.departmentName} (${candidate.departmentCode})`
          : "-",
        startDate: payload.startDate,
        endDate: payload.endDate,
        reason: payload.reason ?? null,
        isActive: true,
        createdBy: actor.id,
        revokedAt: null,
        createdAt: new Date().toISOString(),
      };
      setDelegations((prev) => [simulated, ...prev]);
      return;
    }
    router.refresh();
  }

  async function handleRevokeDelegation(delegationId: string) {
    setErrorBanner(null);
    setFeedbackBanner(null);

    const result = await revokeApproverDelegationAction({ delegationId });
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }

    setFeedbackBanner(
      result.message ?? "Delegasi approver sementara telah diakhiri.",
    );
    if (isDemoMode()) {
      const nowIso = new Date().toISOString();
      setDelegations((prev) =>
        prev.map((d) =>
          d.id === delegationId
            ? { ...d, isActive: false, revokedAt: nowIso }
            : d,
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
          <p className="label-micro text-slate-600">
            Alur Persetujuan 2 Lapis · {actor.fullName}
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-slate-900">
            Inbox Approval
          </h1>
        </div>

        <Button
          variant="secondary"
          onClick={() => setIsDelegationOpen(true)}
        >
          <UserSwitch size={18} weight="regular" aria-hidden="true" />
          <span>Delegasi Approver</span>
        </Button>
      </header>

      {/* Active Delegation Info */}
      {activeDelegation ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-l-[3px] border-teal-300 border-l-teal-700 bg-teal-50 px-4 py-3 text-sm text-teal-900">
          <div className="flex items-center gap-2">
            <UserSwitch
              size={18}
              weight="regular"
              aria-hidden="true"
              className="shrink-0 text-teal-700"
            />
            <span>
              Delegasi aktif ke{" "}
              <strong>{activeDelegation.delegateName}</strong> (
              <span className="font-mono tabular-nums">
                {activeDelegation.delegateNik}
              </span>
              ) untuk{" "}
              <span className="font-mono tabular-nums">
                {formatDateWib(activeDelegation.startDate)} –{" "}
                {formatDateWib(activeDelegation.endDate)}
              </span>
              .
            </span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setIsDelegationOpen(true)}
          >
            Kelola
          </Button>
        </div>
      ) : null}

      {/* Error Banner */}
      {errorBanner ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-[3px] border-red-300 border-l-red-700 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <div className="flex items-center gap-2">
            <WarningCircle
              size={18}
              weight="regular"
              aria-hidden="true"
              className="shrink-0 text-red-700"
            />
            <span>{errorBanner}</span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setErrorBanner(null)}
          >
            Tutup
          </Button>
        </div>
      ) : null}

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

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Filter tab antrean approval"
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "need_action"}
          onClick={() => setTab("need_action")}
          className={[
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors",
            tab === "need_action"
              ? "border-teal-700 bg-teal-700 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
          ].join(" ")}
        >
          <CheckSquareOffset size={18} weight="regular" aria-hidden="true" />
          <span>Perlu Tindakan</span>
          <span className="font-mono text-xs tabular-nums opacity-85">
            ({tabCounts.need_action})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "escalated_hr"}
          onClick={() => setTab("escalated_hr")}
          className={[
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors",
            tab === "escalated_hr"
              ? "border-orange-600 bg-orange-600 text-white"
              : "border-orange-300 bg-orange-50 text-orange-900 hover:bg-orange-100",
          ].join(" ")}
        >
          <ArrowCircleUpRight size={18} weight="regular" aria-hidden="true" />
          <span>Ter-eskalasi ke HR</span>
          <span className="font-mono text-xs tabular-nums opacity-90">
            ({tabCounts.escalated_hr})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "history"}
          onClick={() => setTab("history")}
          className={[
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors",
            tab === "history"
              ? "border-teal-700 bg-teal-700 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
          ].join(" ")}
        >
          <ClockCounterClockwise
            size={18}
            weight="regular"
            aria-hidden="true"
          />
          <span>Riwayat</span>
          <span className="font-mono text-xs tabular-nums opacity-85">
            ({tabCounts.history})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "delegations"}
          onClick={() => setTab("delegations")}
          className={[
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors",
            tab === "delegations"
              ? "border-teal-700 bg-teal-700 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
          ].join(" ")}
        >
          <UserSwitch size={18} weight="regular" aria-hidden="true" />
          <span>Delegasi OOO</span>
          <span className="font-mono text-xs tabular-nums opacity-85">
            ({tabCounts.delegations})
          </span>
        </button>
      </div>

      {tab === "delegations" ? (
        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="font-heading text-base font-bold text-slate-900">
                Delegasi Approval (Out of Office)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Atur approver pengganti selama cuti/dinas luar. Semua keputusan
                oleh delegate tercatat otomatis di audit log dengan jejak{" "}
                <span className="font-mono">actedOnBehalfOf</span>.
              </p>
            </div>
            <Button size="sm" onClick={() => setIsDelegationOpen(true)}>
              <Plus size={16} weight="regular" aria-hidden="true" />
              <span>Tambah Delegasi</span>
            </Button>
          </div>

          {delegations.length === 0 ? (
            <EmptyState
              icon={<UserSwitch size={36} weight="regular" />}
              title="Belum ada delegasi OOO"
              description="Tambahkan delegasi bila Anda sedang cuti atau dinas luar agar antrean tim tetap berjalan."
              action={
                <Button size="sm" onClick={() => setIsDelegationOpen(true)}>
                  <Plus size={16} weight="regular" aria-hidden="true" />
                  <span>Atur Delegasi Baru</span>
                </Button>
              }
            />
          ) : (
            <ul className="space-y-2.5">
              {delegations.map((del) => {
                const canRevoke =
                  del.isActive &&
                  (del.leadId === actor.id ||
                    actor.role === "hr_ga" ||
                    actor.role === "admin");
                return (
                  <li
                    key={del.id}
                    className={[
                      "flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-[3px] p-3.5 text-sm",
                      del.isActive
                        ? "border-slate-200 border-l-teal-700 bg-teal-50/30"
                        : "border-slate-200 border-l-slate-400 bg-slate-50",
                    ].join(" ")}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {del.leadName}{" "}
                          <span className="font-mono text-xs font-normal tabular-nums text-slate-600">
                            ({del.leadNik})
                          </span>
                        </span>
                        <span className="text-xs text-slate-500">→</span>
                        <span className="font-semibold text-teal-800">
                          {del.delegateName}{" "}
                          <span className="font-mono text-xs font-normal tabular-nums text-slate-600">
                            ({del.delegateNik})
                          </span>
                        </span>
                        <span
                          className={[
                            "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                            del.isActive
                              ? "border-emerald-300 bg-emerald-100 text-emerald-800"
                              : "border-slate-300 bg-slate-100 text-slate-600",
                          ].join(" ")}
                        >
                          {del.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <p className="font-mono text-xs tabular-nums text-slate-600">
                        Periode: {formatDateWib(del.startDate)} –{" "}
                        {formatDateWib(del.endDate)} · {del.departmentName}
                      </p>
                      {del.reason ? (
                        <p className="text-xs text-slate-700">
                          Alasan: {del.reason}
                        </p>
                      ) : null}
                      {del.revokedAt ? (
                        <p className="font-mono text-[11px] tabular-nums text-slate-500">
                          Dicabut pada {formatDateTimeWib(del.revokedAt)}
                        </p>
                      ) : null}
                    </div>

                    {canRevoke ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleRevokeDelegation(del.id)}
                      >
                        Nonaktifkan
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : (
        <>
      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div className="relative">
          <label htmlFor="approvals-search" className="sr-only">
            Cari pengajuan di antrean approval
          </label>
          <MagnifyingGlass
            size={18}
            weight="regular"
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            id="approvals-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari CUTI / IZIN / SPL / ABS, nama, NIK..."
            className="pl-10"
          />
        </div>

        <Select
          aria-label="Filter jenis pengajuan"
          value={typeFilter}
          onChange={(e) =>
            setTypeFilter(e.target.value as RequestType | "all")
          }
        >
          <option value="all">Semua Jenis Pengajuan</option>
          {(Object.keys(REQUEST_TYPE_LABELS) as RequestType[]).map((key) => (
            <option key={key} value={key}>
              {REQUEST_TYPE_LABELS[key]}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter departemen"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
        >
          <option value="all">Semua Departemen</option>
          {departments.map((dept) => (
            <option key={dept.code} value={dept.code}>
              {dept.name} ({dept.code})
            </option>
          ))}
        </Select>
      </div>

      {/* Data List */}
      <ResponsiveDataList
        items={filteredItems}
        keyExtractor={(item) => item.id}
        emptyState={
          <EmptyState
            icon={<CheckSquareOffset size={36} weight="regular" />}
            title="Antrean bersih"
            description="Tidak ada pengajuan yang cocok pada tab dan filter saat ini."
          />
        }
        columns={[
          {
            key: "req",
            header: "Dokumen & Pemohon",
            render: (item) => (
              <div>
                <p className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                  {item.requestNo}
                </p>
                <p className="font-semibold text-slate-900">
                  {item.requesterName}
                </p>
                <p className="text-xs text-slate-600">
                  <span className="font-mono tabular-nums">
                    {item.requesterNik}
                  </span>{" "}
                  · {item.departmentCode}
                </p>
              </div>
            ),
          },
          {
            key: "summary",
            header: "Detail Pengajuan",
            render: (item) => (
              <div className="max-w-sm">
                <p className="font-semibold text-slate-900">
                  {item.summaryTitle}
                </p>
                <p className="font-mono text-xs tabular-nums text-slate-600">
                  {item.scheduleMono}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-700">
                  {item.detailText}
                </p>
                {item.attachmentFileName ? (
                  <p className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-teal-700">
                    <Paperclip size={12} weight="regular" aria-hidden="true" />
                    <span>{item.attachmentFileName}</span>
                  </p>
                ) : null}
              </div>
            ),
          },
          {
            key: "status",
            header: "Status & SLA Lead",
            render: (item) => (
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge domain="approval" status={item.status} />
                  {item.escalatedFromLead || item.escalatedAt ? (
                    <StatusBadge
                      domain="escalation"
                      status="escalated"
                      labelOverride="Tereskalasi (SLA Lewat)"
                    />
                  ) : item.isOverdueSla ? (
                    <StatusBadge
                      domain="escalation"
                      status="escalated"
                      labelOverride="SLA Lewat"
                    />
                  ) : item.isNearDeadline ? (
                    <StatusBadge domain="escalation" status="warning" />
                  ) : null}
                  {item.isDelegated ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-teal-300 bg-teal-50 px-2 py-1 text-xs font-semibold leading-none text-teal-900">
                      <UserSwitch
                        size={13}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>Via Delegasi</span>
                    </span>
                  ) : null}
                </div>
                {item.isDelegated && item.delegatedFromName ? (
                  <p className="text-[11px] text-teal-800">
                    Delegasi dari <strong>{item.delegatedFromName}</strong>
                  </p>
                ) : null}
                {item.status === "waiting_lead" ? (
                  <p className="font-mono text-[11px] tabular-nums text-slate-600">
                    Batas Lead: {formatDateTimeWib(item.leadDeadlineAt)}
                  </p>
                ) : item.lastDecisionBy ? (
                  <p className="text-[11px] text-slate-600">
                    Oleh <strong>{item.lastDecisionBy}</strong>
                  </p>
                ) : null}
                {item.rejectReason ? (
                  <p className="text-[11px] font-medium text-red-700">
                    Alasan: {item.rejectReason}
                  </p>
                ) : null}
              </div>
            ),
          },
          {
            key: "actions",
            header: "Tindakan",
            align: "right",
            render: (item) => {
              const actionable = canActorDecide(item);
              return (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {actionable ? (
                    <>
                      <Button size="sm" onClick={() => handleApprove(item)}>
                        <Check size={16} weight="regular" aria-hidden="true" />
                        <span>Setujui</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setRejectTarget(item)}
                      >
                        <X size={16} weight="regular" aria-hidden="true" />
                        <span>Tolak</span>
                      </Button>
                    </>
                  ) : (
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      {item.lastDecisionAt
                        ? formatDateTimeWib(item.lastDecisionAt)
                        : "Menunggu HR"}
                    </span>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setDetailTarget(item)}
                  >
                    <ChatCircleText
                      size={16}
                      weight="regular"
                      aria-hidden="true"
                    />
                    <span>Detail & Chatter</span>
                  </Button>
                </div>
              );
            },
          },
        ]}
        renderMobileCard={(item) => {
          const actionable = canActorDecide(item);
          return (
            <div
              className={`rounded-lg border border-l-[3px] border-slate-200 bg-white p-4 ${getApprovalCardAccent(item)}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                  {item.requestNo}
                </span>
                <StatusBadge domain="approval" status={item.status} />
              </div>

              {item.escalatedFromLead ||
              item.escalatedAt ||
              item.isOverdueSla ||
              item.isNearDeadline ||
              item.isDelegated ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {item.escalatedFromLead || item.escalatedAt ? (
                    <StatusBadge
                      domain="escalation"
                      status="escalated"
                      labelOverride="Tereskalasi (SLA Lewat)"
                    />
                  ) : item.isOverdueSla ? (
                    <StatusBadge
                      domain="escalation"
                      status="escalated"
                      labelOverride="SLA Lewat"
                    />
                  ) : item.isNearDeadline ? (
                    <StatusBadge domain="escalation" status="warning" />
                  ) : null}
                  {item.isDelegated ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-teal-300 bg-teal-50 px-2 py-1 text-xs font-semibold leading-none text-teal-900">
                      <UserSwitch
                        size={13}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>Via Delegasi</span>
                    </span>
                  ) : null}
                </div>
              ) : null}

              <p className="mt-2 text-base font-semibold text-slate-900">
                {item.requesterName}
              </p>
              <p className="text-xs text-slate-600">
                <span className="font-mono tabular-nums">
                  {item.requesterNik}
                </span>{" "}
                · {item.departmentName}
              </p>

              <div className="mt-2.5 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs">
                <p className="font-semibold text-slate-900">
                  {item.summaryTitle}
                </p>
                <p className="mt-0.5 font-mono tabular-nums text-slate-600">
                  {item.scheduleMono}
                </p>
                <p className="mt-1 text-slate-700">{item.detailText}</p>
              </div>

              {item.rejectReason ? (
                <p className="mt-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-800">
                  <strong>Alasan ditolak:</strong> {item.rejectReason}
                </p>
              ) : null}

              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                {actionable ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      fullWidth
                      onClick={() => handleApprove(item)}
                    >
                      <Check size={16} weight="regular" aria-hidden="true" />
                      <span>Setujui</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      fullWidth
                      onClick={() => setRejectTarget(item)}
                    >
                      <X size={16} weight="regular" aria-hidden="true" />
                      <span>Tolak</span>
                    </Button>
                  </div>
                ) : null}
                <Button
                  size="sm"
                  variant="secondary"
                  fullWidth
                  onClick={() => setDetailTarget(item)}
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
        </>
      )}

      <RejectRequestModal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        item={rejectTarget}
        onConfirmReject={handleConfirmReject}
      />

      <DelegationModal
        open={isDelegationOpen}
        onClose={() => setIsDelegationOpen(false)}
        delegations={delegations}
        candidates={delegateCandidates}
        onCreateDelegation={handleCreateDelegation}
        onRevokeDelegation={handleRevokeDelegation}
      />

      <Drawer
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={
          detailTarget
            ? `${REQUEST_TYPE_LABELS[detailTarget.type]} — ${detailTarget.summaryTitle}`
            : "Detail Approval"
        }
        subtitle={
          detailTarget
            ? `${detailTarget.requesterName} (${detailTarget.requesterNik}) · ${detailTarget.departmentName}`
            : undefined
        }
        headerMeta={
          detailTarget ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold tabular-nums text-teal-700">
                {detailTarget.requestNo}
              </span>
              <StatusBadge domain="approval" status={detailTarget.status} />
              {detailTarget.escalatedFromLead || detailTarget.escalatedAt ? (
                <StatusBadge
                  domain="escalation"
                  status="escalated"
                  labelOverride="Tereskalasi (SLA Lewat)"
                />
              ) : detailTarget.isOverdueSla ? (
                <StatusBadge
                  domain="escalation"
                  status="escalated"
                  labelOverride="SLA Lewat"
                />
              ) : detailTarget.isNearDeadline ? (
                <StatusBadge domain="escalation" status="warning" />
              ) : null}
              {detailTarget.isDelegated ? (
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-teal-300 bg-teal-50 px-2 py-1 text-xs font-semibold leading-none text-teal-900">
                  <UserSwitch size={13} weight="regular" aria-hidden="true" />
                  <span>Via Delegasi</span>
                </span>
              ) : null}
            </div>
          ) : null
        }
        footer={
          detailTarget ? (
            <>
              {canActorDecide(detailTarget) ? (
                <>
                  <Button
                    size="sm"
                    onClick={async () => {
                      await handleApprove(detailTarget);
                      setDetailTarget(null);
                    }}
                  >
                    <Check size={16} weight="regular" aria-hidden="true" />
                    <span>Setujui</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      const target = detailTarget;
                      setDetailTarget(null);
                      setRejectTarget(target);
                    }}
                  >
                    <X size={16} weight="regular" aria-hidden="true" />
                    <span>Tolak</span>
                  </Button>
                </>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setDetailTarget(null)}
              >
                Tutup
              </Button>
            </>
          ) : null
        }
        maxWidthClass="max-w-2xl"
      >
        {detailTarget ? (
          <div className="space-y-5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <dt className="label-micro text-slate-500">Pemohon</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {detailTarget.requesterName}{" "}
                    <span className="font-mono text-xs font-normal tabular-nums text-slate-600">
                      ({detailTarget.requesterNik})
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="label-micro text-slate-500">Jadwal</dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                    {detailTarget.scheduleMono}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="label-micro text-slate-500">
                    Rincian Pengajuan
                  </dt>
                  <dd className="mt-0.5 text-slate-800">
                    {detailTarget.detailText}
                  </dd>
                </div>
                {detailTarget.attachmentFileName ? (
                  <div className="sm:col-span-2">
                    <dt className="label-micro text-slate-500">Lampiran</dt>
                    <dd className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-teal-700">
                      <Paperclip
                        size={14}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>{detailTarget.attachmentFileName}</span>
                    </dd>
                  </div>
                ) : null}
                {detailTarget.rejectReason ? (
                  <div className="sm:col-span-2">
                    <dt className="label-micro text-red-700">
                      Alasan Penolakan
                    </dt>
                    <dd className="mt-1 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                      {detailTarget.rejectReason}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <RecordChatter
              entityType="request"
              entityId={detailTarget.id}
              actorRole={actor.role}
            />
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}