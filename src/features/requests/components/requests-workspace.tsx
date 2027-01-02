"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarBlank,
  CheckCircle,
  Eye,
  FileText,
  Info,
  MagnifyingGlass,
  Paperclip,
  Plus,
  Users,
  WarningCircle,
} from "@phosphor-icons/react/ssr";
import type { HrCompensationPolicySetting } from "@/shared/constants/defaults";
import { isDemoMode } from "@/shared/lib/demo";
import { formatDateWib } from "@/shared/lib/format";
import { explainAnnualLeaveStatus } from "@/shared/lib/hr-rules";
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
import {
  cancelHrRequestAction,
  createHrRequestAction,
} from "@/features/requests/actions";
import { CreateRequestModal } from "@/features/requests/components/create-request-modal";
import { MonthlyRecapPanel } from "@/features/requests/components/monthly-recap-panel";
import { RequestDetailModal } from "@/features/requests/components/request-detail-modal";
import { TeamCalendarPanel } from "@/features/requests/components/team-calendar-panel";
import { RecordChatter } from "@/features/chatter/components/record-chatter";
import { useEnabledModules } from "@/features/feature-flags/context";
import {
  ATTENDANCE_ISSUE_LABELS,
  LEAVE_SUBTYPE_LABELS,
  PERMIT_CATEGORY_LABELS,
  REQUEST_TYPE_LABELS,
} from "@/features/requests/mock-data";
import type {
  HrRequestItem,
  LeaveBalanceSummary,
  RequestActorProfile,
  RequestPayload,
  RequestStatus,
  RequestType,
} from "@/features/requests/types";

type RequestsTab = "mine" | "recap" | "calendar";

const STATUS_CARD_ACCENT: Record<string, string> = {
  draft: "border-l-slate-400",
  waiting_lead: "border-l-amber-600",
  pending_hr: "border-l-sky-600",
  approved: "border-l-emerald-700",
  rejected: "border-l-red-700",
  cancelled: "border-l-slate-400",
};

function summarizePayload(payload: RequestPayload): {
  title: string;
  scheduleMono: string;
} {
  switch (payload.kind) {
    case "leave":
      return {
        title: LEAVE_SUBTYPE_LABELS[payload.leaveSubtype] ?? "Cuti",
        scheduleMono: `${formatDateWib(payload.startDate)} – ${formatDateWib(payload.endDate)} (${payload.durationDays}h)`,
      };
    case "permit":
      return {
        title: PERMIT_CATEGORY_LABELS[payload.permitCategory] ?? "Izin",
        scheduleMono: `${formatDateWib(payload.date)} · ${payload.startTime}–${payload.endTime}`,
      };
    case "overtime":
      return {
        title: `SPL ${payload.mode === "rencana" ? "Rencana" : "Aktual"}`,
        scheduleMono: `${formatDateWib(payload.date)} · ${payload.durationHours} jam`,
      };
    case "attendance_fix":
      return {
        title: ATTENDANCE_ISSUE_LABELS[payload.issueCategory] ?? "Koreksi Absen",
        scheduleMono: `${formatDateWib(payload.date)} · ${payload.expectedClockIn}–${payload.expectedClockOut}`,
      };
  }
}

function ApprovalStepIndicator({ item }: { item: HrRequestItem }) {
  const leadDone =
    item.status === "pending_hr" || item.status === "approved";
  const hrDone = item.status === "approved";
  const rejected = item.status === "rejected";

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
      <span
        className={[
          "rounded-xs border px-1.5 py-0.5",
          item.escalatedFromLead
            ? "border-orange-400 bg-orange-100 text-orange-900"
            : leadDone
              ? "border-emerald-400 bg-emerald-50 text-emerald-800"
              : rejected
                ? "border-red-400 bg-red-50 text-red-800"
                : "border-amber-400 bg-amber-50 text-amber-900",
        ].join(" ")}
      >
        {item.escalatedFromLead ? "L1 Eskalasi" : leadDone ? "L1 OK" : "L1 Lead"}
      </span>
      <span aria-hidden="true" className="text-slate-400">
        →
      </span>
      <span
        className={[
          "rounded-xs border px-1.5 py-0.5",
          hrDone
            ? "border-emerald-400 bg-emerald-50 text-emerald-800"
            : item.status === "pending_hr"
              ? "border-sky-400 bg-sky-50 text-sky-900"
              : "border-slate-300 bg-slate-50 text-slate-600",
        ].join(" ")}
      >
        {hrDone ? "L2 OK" : "L2 HR"}
      </span>
    </div>
  );
}

export function RequestsWorkspace({
  actor,
  actorProfile,
  hrPolicy,
  initialRequests,
  leaveBalance,
}: {
  actor: ActiveEmployeeSession;
  actorProfile: RequestActorProfile;
  hrPolicy: HrCompensationPolicySetting;
  initialRequests: HrRequestItem[];
  leaveBalance: LeaveBalanceSummary;
}) {
  const router = useRouter();
  const { chatter: chatterEnabled } = useEnabledModules();
  const [tab, setTab] = useState<RequestsTab>("mine");
  const [requests, setRequests] = useState<HrRequestItem[]>(initialRequests);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<RequestType | "all">("all");
  const [statusFilter, setStatusFilter] = useState<RequestStatus | "all">(
    "all",
  );
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<HrRequestItem | null>(
    null,
  );
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const leaveExplanation = useMemo(
    () =>
      explainAnnualLeaveStatus({
        contractType: actorProfile.contractType,
        joinDateIso: actorProfile.currentJoinDate,
        referenceDateIso: new Date().toISOString().slice(0, 10),
        entitledDays: leaveBalance.quotaDays,
        usedDays: leaveBalance.usedDays,
      }),
    [
      actorProfile.contractType,
      actorProfile.currentJoinDate,
      leaveBalance.quotaDays,
      leaveBalance.usedDays,
    ],
  );

  useEffect(() => {
    setRequests(initialRequests);
  }, [initialRequests]);

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((item) => {
      if (typeFilter !== "all" && item.type !== typeFilter) {
        return false;
      }
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (q) {
        const summary = summarizePayload(item.payload);
        const hay = `${item.requestNo} ${item.requesterName} ${REQUEST_TYPE_LABELS[item.type]} ${summary.title} ${item.attachmentFileName ?? ""}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [requests, search, typeFilter, statusFilter]);

  async function handleCreateRequest(data: {
    type: RequestType;
    payload: RequestPayload;
    attachmentFileName: string | null;
    attachmentSizeBytes: number | null;
  }) {
    setErrorBanner(null);
    setFeedbackBanner(null);

    const result = await createHrRequestAction({
      payload: data.payload,
      saveAsDraft: false,
    });

    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }

    setTab("mine");
    setFeedbackBanner(
      result.message ??
        `Pengajuan ${result.data.requestNo} (${REQUEST_TYPE_LABELS[data.type]}) berhasil dikirim.`,
    );
    if (isDemoMode()) {
      const nowIso = new Date().toISOString();
      const simulatedPayload: RequestPayload =
        data.payload.kind === "overtime"
          ? {
              ...data.payload,
              contractTypeSnapshot: actorProfile.contractType,
              estimatedHourlyRate:
                hrPolicy.byContractType[actorProfile.contractType]
                  .overtimeHourlyRate,
              estimatedOvertimePay: Math.round(
                data.payload.durationHours *
                  hrPolicy.byContractType[actorProfile.contractType]
                    .overtimeHourlyRate,
              ),
            }
          : data.payload;
      const simulated: HrRequestItem = {
        id: result.data.id,
        requestNo: result.data.requestNo,
        type: data.type,
        requesterId: actor.id,
        requesterNik: actor.nik,
        requesterName: actor.fullName,
        departmentId: actor.departmentId,
        departmentName: actorProfile.departmentName,
        currentLeadName: null,
        status: result.data.status as RequestStatus,
        submittedAt: nowIso,
        leadWarningAt: null,
        leadDeadlineAt: null,
        isNearDeadline: false,
        escalatedFromLead: false,
        escalatedAt: null,
        payload: simulatedPayload,
        attachmentFileName: data.attachmentFileName,
        attachmentSizeBytes: data.attachmentSizeBytes,
        rejectReason: null,
        approvalHistory: [
          {
            id: `demo-appr-${Date.now()}`,
            stepLevel: 1,
            actorName: actor.fullName,
            actorRoleLabel: "Karyawan",
            action: "submit",
            note: "Pengajuan dikirim (simulasi mode demo).",
            createdAt: nowIso,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setRequests((prev) => [simulated, ...prev]);
      return;
    }
    router.refresh();
  }

  async function handleCancelRequest(requestId: string) {
    setErrorBanner(null);
    setFeedbackBanner(null);

    const result = await cancelHrRequestAction({ requestId });
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }

    setSelectedRequest(null);
    setFeedbackBanner(
      result.message ??
        `Pengajuan ${result.data.requestNo} telah dibatalkan.`,
    );
    if (isDemoMode()) {
      setRequests((prev) =>
        prev.map((item) =>
          item.id === requestId
            ? {
                ...item,
                status: "cancelled",
                updatedAt: new Date().toISOString(),
              }
            : item,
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
            Layanan Mandiri HR · {actor.fullName}
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-slate-900">
            Pengajuan HR
          </h1>
        </div>

        <Button onClick={() => setIsCreateOpen(true)}>
          <Plus size={18} weight="regular" aria-hidden="true" />
          <span>Buat Pengajuan</span>
        </Button>
      </header>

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

      {/* Ringkasan Kuota Cuti */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card
          className={`border-l-[3px] ${leaveExplanation.eligible ? "border-l-teal-700" : "border-l-amber-600"}`}
        >
          <CardBody>
            <p className="label-micro text-slate-600">
              Sisa Kuota Cuti ({leaveBalance.year})
            </p>
            <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-teal-700">
              {leaveBalance.remainingDays}
              <span className="ml-1.5 text-sm font-semibold text-slate-600">
                / {leaveBalance.quotaDays} hari
              </span>
            </p>
            <div
              className={[
                "mt-2.5 flex items-start gap-1.5 rounded-md border px-2.5 py-2 text-xs leading-snug",
                leaveExplanation.eligible
                  ? "border-teal-200 bg-teal-50 text-teal-900"
                  : "border-amber-300 bg-amber-50 text-amber-900",
              ].join(" ")}
            >
              <Info
                size={15}
                weight="regular"
                aria-hidden="true"
                className="mt-0.5 shrink-0"
              />
              <div>
                <p className="font-semibold">{leaveExplanation.reasonTitle}</p>
                <p className="mt-0.5 opacity-90">
                  {leaveExplanation.reasonDetail}
                </p>
              </div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <p className="label-micro text-slate-600">Cuti Terpakai</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
              {leaveBalance.usedDays}
              <span className="ml-1.5 text-sm font-semibold text-slate-600">
                hari
              </span>
            </p>
            <p className="text-xs text-slate-600">Sudah disetujui final HR</p>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <p className="label-micro text-slate-600">Menunggu Approval</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-800">
              {leaveBalance.pendingDays}
              <span className="ml-1.5 text-sm font-semibold text-slate-600">
                hari
              </span>
            </p>
            <p className="text-xs text-slate-600">Sedang diproses L1 / L2</p>
          </CardBody>
        </Card>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Tampilan pengajuan HR"
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "mine"}
          onClick={() => setTab("mine")}
          className={[
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors",
            tab === "mine"
              ? "border-teal-700 bg-teal-700 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
          ].join(" ")}
        >
          <CalendarBlank size={18} weight="regular" aria-hidden="true" />
          <span>Pengajuan Saya</span>
          <span className="font-mono text-xs tabular-nums opacity-85">
            ({requests.length})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "recap"}
          onClick={() => setTab("recap")}
          className={[
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors",
            tab === "recap"
              ? "border-teal-700 bg-teal-700 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
          ].join(" ")}
        >
          <FileText size={18} weight="regular" aria-hidden="true" />
          <span>Rekap Bulanan & Slip SPL</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "calendar"}
          onClick={() => setTab("calendar")}
          className={[
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors",
            tab === "calendar"
              ? "border-teal-700 bg-teal-700 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
          ].join(" ")}
        >
          <Users size={18} weight="regular" aria-hidden="true" />
          <span>Kalender Tim</span>
        </button>
      </div>

      {tab === "mine" ? (
        <>
          {/* Filter Bar */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3">
            <div className="relative">
              <label htmlFor="requests-search" className="sr-only">
                Cari nomor pengajuan
              </label>
              <MagnifyingGlass
                size={18}
                weight="regular"
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="requests-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari CUTI / IZIN / SPL / ABS..."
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
              <option value="leave">Cuti</option>
              <option value="permit">Izin</option>
              <option value="overtime">Lembur / SPL</option>
              <option value="attendance_fix">Koreksi Absen</option>
            </Select>

            <Select
              aria-label="Filter status approval"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as RequestStatus | "all")
              }
            >
              <option value="all">Semua Status Approval</option>
              <option value="waiting_lead">Menunggu Atasan (L1)</option>
              <option value="pending_hr">Menunggu HR (L2)</option>
              <option value="approved">Disetujui Final</option>
              <option value="rejected">Ditolak</option>
              <option value="cancelled">Dibatalkan</option>
            </Select>
          </div>

          <ResponsiveDataList
            items={filteredRequests}
            keyExtractor={(item) => item.id}
            emptyState={
              <EmptyState
                icon={<CalendarBlank size={36} weight="regular" />}
                title="Tidak ada pengajuan yang cocok"
                description="Ubah filter pencarian/status atau buat pengajuan HR baru."
                action={
                  <Button size="sm" onClick={() => setIsCreateOpen(true)}>
                    <Plus size={16} weight="regular" aria-hidden="true" />
                    <span>Buat Pengajuan</span>
                  </Button>
                }
              />
            }
            columns={[
              {
                key: "no",
                header: "No. Dokumen",
                render: (item) => (
                  <div>
                    <p className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                      {item.requestNo}
                    </p>
                    <p className="text-xs font-semibold text-slate-700">
                      {REQUEST_TYPE_LABELS[item.type]}
                    </p>
                  </div>
                ),
              },
              {
                key: "summary",
                header: "Rincian & Jadwal",
                render: (item) => {
                  const summary = summarizePayload(item.payload);
                  return (
                    <div>
                      <p className="font-semibold text-slate-900">
                        {summary.title}
                      </p>
                      <p className="font-mono text-xs tabular-nums text-slate-600">
                        {summary.scheduleMono}
                      </p>
                      {item.attachmentFileName ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-teal-700">
                          <Paperclip
                            size={12}
                            weight="regular"
                            aria-hidden="true"
                          />
                          <span className="max-w-44 truncate">
                            {item.attachmentFileName}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  );
                },
              },
              {
                key: "flow",
                header: "Approval 2 Lapis",
                render: (item) => (
                  <div className="space-y-1.5">
                    <ApprovalStepIndicator item={item} />
                    <div className="flex flex-wrap gap-1.5">
                      <StatusBadge domain="approval" status={item.status} />
                      {item.escalatedFromLead ? (
                        <StatusBadge domain="escalation" status="escalated" />
                      ) : item.isNearDeadline ? (
                        <StatusBadge domain="escalation" status="warning" />
                      ) : null}
                    </div>
                  </div>
                ),
              },
              {
                key: "action",
                header: "Aksi",
                align: "right",
                render: (item) => (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedRequest(item)}
                  >
                    <Eye size={16} weight="regular" aria-hidden="true" />
                    <span>Detail</span>
                  </Button>
                ),
              },
            ]}
            renderMobileCard={(item) => {
              const summary = summarizePayload(item.payload);
              return (
                <div
                  className={`rounded-lg border border-l-[3px] border-slate-200 bg-white p-4 ${STATUS_CARD_ACCENT[item.status] ?? "border-l-slate-400"}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                      {item.requestNo}
                    </span>
                    <StatusBadge domain="approval" status={item.status} />
                  </div>
                  <p className="mt-1.5 text-base font-semibold text-slate-900">
                    {REQUEST_TYPE_LABELS[item.type]} · {summary.title}
                  </p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-600">
                    {summary.scheduleMono}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <ApprovalStepIndicator item={item} />
                    {item.escalatedFromLead ? (
                      <StatusBadge domain="escalation" status="escalated" />
                    ) : item.isNearDeadline ? (
                      <StatusBadge domain="escalation" status="warning" />
                    ) : null}
                  </div>
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <Button
                      size="sm"
                      variant="secondary"
                      fullWidth
                      onClick={() => setSelectedRequest(item)}
                    >
                      Lihat Detail & Timeline
                    </Button>
                  </div>
                </div>
              );
            }}
          />
        </>
      ) : tab === "recap" ? (
        <MonthlyRecapPanel
          actorProfile={actorProfile}
          requests={requests}
          hrPolicy={hrPolicy}
        />
      ) : (
        <TeamCalendarPanel />
      )}

      <CreateRequestModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        leaveBalance={leaveBalance}
        onSubmitRequest={handleCreateRequest}
      />

      <RequestDetailModal
        open={Boolean(selectedRequest)}
        onClose={() => setSelectedRequest(null)}
        request={selectedRequest}
        onCancelRequest={handleCancelRequest}
        chatter={
          selectedRequest && chatterEnabled ? (
            <RecordChatter
              entityType="request"
              entityId={selectedRequest.id}
              actorRole={actor.role}
            />
          ) : null
        }
      />
    </div>
  );
}