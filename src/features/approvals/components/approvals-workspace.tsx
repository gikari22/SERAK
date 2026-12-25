"use client";

import { useMemo, useState } from "react";
import {
  ArrowCircleUpRight,
  Check,
  CheckCircle,
  CheckSquareOffset,
  ClockCounterClockwise,
  MagnifyingGlass,
  Paperclip,
  UserSwitch,
  X,
} from "@phosphor-icons/react/ssr";
import { formatDateTimeWib, formatDateWib } from "@/shared/lib/format";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import {
  Button,
  EmptyState,
  Input,
  ResponsiveDataList,
  Select,
  StatusBadge,
} from "@/shared/ui";
import { DelegationModal } from "@/features/approvals/components/delegation-modal";
import { RejectRequestModal } from "@/features/approvals/components/reject-request-modal";
import {
  MOCK_APPROVAL_DEPARTMENTS,
  MOCK_APPROVAL_QUEUE,
  MOCK_DELEGATE_CANDIDATES,
  MOCK_DELEGATIONS,
} from "@/features/approvals/mock-data";
import type {
  ApprovalQueueItem,
  ApprovalQueueTab,
  ApproverDelegationRecord,
} from "@/features/approvals/types";
import { REQUEST_TYPE_LABELS } from "@/features/requests/mock-data";
import type { RequestType } from "@/features/requests/types";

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
}: {
  actor: ActiveEmployeeSession;
}) {
  const [tab, setTab] = useState<ApprovalQueueTab>("need_action");
  const [items, setItems] = useState<ApprovalQueueItem[]>(() =>
    MOCK_APPROVAL_QUEUE.map((item) => ({ ...item })),
  );
  const [delegations, setDelegations] = useState<ApproverDelegationRecord[]>(
    () => MOCK_DELEGATIONS.map((item) => ({ ...item })),
  );

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<RequestType | "all">("all");
  const [deptFilter, setDeptFilter] = useState("all");

  const [rejectTarget, setRejectTarget] = useState<ApprovalQueueItem | null>(
    null,
  );
  const [isDelegationOpen, setIsDelegationOpen] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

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
    }),
    [items],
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

  const activeDelegation = delegations.find((d) => d.isActive) ?? null;

  function handleApprove(item: ApprovalQueueItem) {
    // TODO: connect to Server Action
    const nextStatus =
      item.status === "waiting_lead" ? "pending_hr" : "approved";
    const nowIso = "2026-12-25T10:00:00.000Z";

    setItems((prev) =>
      prev.map((row) =>
        row.id === item.id
          ? {
              ...row,
              status: nextStatus,
              stepLevel: nextStatus === "pending_hr" ? 2 : row.stepLevel,
              isNearDeadline: false,
              lastDecisionBy: actor.fullName,
              lastDecisionAt: nowIso,
              lastDecisionNote:
                nextStatus === "pending_hr"
                  ? "Disetujui tahap 1 oleh Atasan, diteruskan ke HR."
                  : "Disetujui final oleh HR.",
            }
          : row,
      ),
    );

    setFeedbackBanner(
      nextStatus === "pending_hr"
        ? `${item.requestNo} disetujui tahap 1 dan diteruskan ke antrean HR.`
        : `${item.requestNo} disetujui final.`,
    );
  }

  function handleConfirmReject(requestId: string, reason: string) {
    const target = items.find((i) => i.id === requestId);
    // TODO: connect to Server Action
    setItems((prev) =>
      prev.map((row) =>
        row.id === requestId
          ? {
              ...row,
              status: "rejected",
              isNearDeadline: false,
              rejectReason: reason,
              lastDecisionBy: actor.fullName,
              lastDecisionAt: "2026-12-25T10:00:00.000Z",
              lastDecisionNote: reason,
            }
          : row,
      ),
    );
    setFeedbackBanner(
      `${target?.requestNo ?? "Pengajuan"} ditolak dengan alasan tercatat.`,
    );
  }

  function handleCreateDelegation(payload: {
    delegateId: string;
    startDate: string;
    endDate: string;
  }) {
    const cand = MOCK_DELEGATE_CANDIDATES.find(
      (c) => c.id === payload.delegateId,
    );
    if (!cand) return;
    // TODO: connect to Server Action
    const created: ApproverDelegationRecord = {
      id: `del-mock-${Date.now()}`,
      leadId: actor.id,
      leadNik: actor.nik,
      leadName: actor.fullName,
      delegateId: cand.id,
      delegateNik: cand.nik,
      delegateName: cand.fullName,
      departmentName: `${cand.departmentName} (${cand.departmentCode})`,
      startDate: payload.startDate,
      endDate: payload.endDate,
      isActive: true,
      createdAt: "2026-12-25T10:00:00.000Z",
    };
    setDelegations((prev) => [created, ...prev]);
    setFeedbackBanner(
      `Delegasi approver kepada ${cand.fullName} (${cand.nik}) aktif sampai ${formatDateWib(payload.endDate)}.`,
    );
  }

  function handleRevokeDelegation(delegationId: string) {
    // TODO: connect to Server Action
    setDelegations((prev) =>
      prev.map((d) => (d.id === delegationId ? { ...d, isActive: false } : d)),
    );
    setFeedbackBanner("Delegasi approver sementara telah diakhiri.");
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="label-micro text-slate-600">
            Alur Persetujuan 2 Lapis
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-slate-900">
            Inbox Approval
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Antrean terpadu Atasan/Lead → HR lengkap dengan peringatan SLA &
            eskalasi otomatis.
          </p>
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
      </div>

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
            placeholder="Cari REQ/2026, nama, NIK..."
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
          {MOCK_APPROVAL_DEPARTMENTS.map((dept) => (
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
                  {item.escalatedFromLead ? (
                    <StatusBadge domain="escalation" status="escalated" />
                  ) : item.isNearDeadline ? (
                    <StatusBadge domain="escalation" status="warning" />
                  ) : null}
                </div>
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
              const actionable =
                item.status === "waiting_lead" || item.status === "pending_hr";
              if (!actionable) {
                return (
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    {formatDateTimeWib(item.lastDecisionAt)}
                  </span>
                );
              }
              return (
                <div className="flex flex-wrap justify-end gap-2">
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
                </div>
              );
            },
          },
        ]}
        renderMobileCard={(item) => {
          const actionable =
            item.status === "waiting_lead" || item.status === "pending_hr";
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

              {(item.escalatedFromLead || item.isNearDeadline) ? (
                <div className="mt-2">
                  {item.escalatedFromLead ? (
                    <StatusBadge domain="escalation" status="escalated" />
                  ) : (
                    <StatusBadge domain="escalation" status="warning" />
                  )}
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

              {actionable ? (
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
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
            </div>
          );
        }}
      />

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
        candidates={MOCK_DELEGATE_CANDIDATES}
        onCreateDelegation={handleCreateDelegation}
        onRevokeDelegation={handleRevokeDelegation}
      />
    </div>
  );
}
