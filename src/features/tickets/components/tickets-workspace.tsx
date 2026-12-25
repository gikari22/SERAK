"use client";

import { useMemo, useState } from "react";
import {
  ChatCircleText,
  CheckCircle,
  MagnifyingGlass,
  Plus,
  Ticket,
} from "@phosphor-icons/react/ssr";
import { DEFAULT_TICKET_SLA_HOURS } from "@/shared/constants/defaults";
import { formatDateTimeWib } from "@/shared/lib/format";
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
import { CreateTicketModal } from "@/features/tickets/components/create-ticket-modal";
import { TicketDetailDrawer } from "@/features/tickets/components/ticket-detail-drawer";
import {
  computeTicketSlaStatus,
  MOCK_TICKET_ASSIGNEES,
  MOCK_TICKET_DEPARTMENTS,
  MOCK_TICKET_REFERENCE_NOW,
  MOCK_TICKETS,
  TICKET_STATUS_LABELS,
} from "@/features/tickets/mock-data";
import type {
  TicketItem,
  TicketPriority,
  TicketSlaStatus,
  TicketStatus,
} from "@/features/tickets/types";

const SLA_CARD_ACCENT: Record<TicketSlaStatus, string> = {
  on_track: "border-l-emerald-700",
  warning: "border-l-amber-600",
  overdue: "border-l-red-700",
};

export function TicketsWorkspace({
  actor,
}: {
  actor: ActiveEmployeeSession;
}) {
  const [tickets, setTickets] = useState<TicketItem[]>(() =>
    MOCK_TICKETS.map((t) => ({
      ...t,
      comments: t.comments.map((c) => ({ ...c })),
    })),
  );

  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<TicketPriority | "all">(
    "all",
  );
  const [slaFilter, setSlaFilter] = useState<TicketSlaStatus | "all">("all");
  const [deptFilter, setDeptFilter] = useState("all");

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) ?? null,
    [tickets, selectedTicketId],
  );

  const enrichedTickets = useMemo(
    () =>
      tickets.map((ticket) => ({
        ticket,
        slaStatus: computeTicketSlaStatus({
          createdAt: ticket.createdAt,
          slaDueAt: ticket.slaDueAt,
          resolvedAt: ticket.resolvedAt,
          closedAt: ticket.closedAt,
          status: ticket.status,
        }),
      })),
    [tickets],
  );

  const summary = useMemo(() => {
    const active = enrichedTickets.filter(
      ({ ticket }) => ticket.status !== "resolved" && ticket.status !== "closed",
    );
    return {
      activeCount: active.length,
      onTrackCount: active.filter((x) => x.slaStatus === "on_track").length,
      warningCount: active.filter((x) => x.slaStatus === "warning").length,
      overdueCount: active.filter((x) => x.slaStatus === "overdue").length,
    };
  }, [enrichedTickets]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedTickets.filter(({ ticket, slaStatus }) => {
      if (priorityFilter !== "all" && ticket.priority !== priorityFilter) {
        return false;
      }
      if (slaFilter !== "all" && slaStatus !== slaFilter) {
        return false;
      }
      if (deptFilter !== "all" && ticket.targetDepartmentId !== deptFilter) {
        return false;
      }
      if (q) {
        const hay = `${ticket.ticketNo} ${ticket.title} ${ticket.erpRefNumber ?? ""} ${ticket.assigneeName ?? ""} ${ticket.reporterName}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [enrichedTickets, search, priorityFilter, slaFilter, deptFilter]);

  function handleCreateTicket(payload: {
    targetDepartmentId: string;
    category: string;
    priority: TicketPriority;
    title: string;
    description: string;
    erpRefNumber: string | null;
    attachmentFileName: string | null;
    attachmentSizeBytes: number | null;
  }) {
    const dept = MOCK_TICKET_DEPARTMENTS.find(
      (d) => d.id === payload.targetDepartmentId,
    );
    const nextNum = String(tickets.length + 1).padStart(4, "0");
    const ticketNo = `TKT/2026/${nextNum}`;
    const slaHours = DEFAULT_TICKET_SLA_HOURS[payload.priority];
    const nowMs = Date.parse(MOCK_TICKET_REFERENCE_NOW);
    const slaDueIso = new Date(nowMs + slaHours * 3_600_000).toISOString();

    const created: TicketItem = {
      id: `tkt-mock-${Date.now()}`,
      ticketNo,
      reporterId: actor.id,
      reporterNik: actor.nik,
      reporterName: actor.fullName,
      sourceDepartmentCode: "OPS",
      sourceDepartmentName: "Departemen Aktif",
      targetDepartmentId: payload.targetDepartmentId,
      targetDepartmentCode: dept?.code ?? "IT",
      targetDepartmentName: dept?.name ?? "-",
      assigneeId: null,
      assigneeNik: null,
      assigneeName: null,
      category: payload.category,
      priority: payload.priority,
      status: "open",
      title: payload.title,
      description: payload.description,
      attachmentFileName: payload.attachmentFileName,
      attachmentSizeBytes: payload.attachmentSizeBytes,
      erpRefNumber: payload.erpRefNumber,
      slaDueAt: slaDueIso,
      resolvedAt: null,
      closedAt: null,
      comments: [],
      createdAt: MOCK_TICKET_REFERENCE_NOW,
      updatedAt: MOCK_TICKET_REFERENCE_NOW,
    };

    // TODO: connect to Server Action
    setTickets((prev) => [created, ...prev]);
    setFeedbackBanner(
      `Tiket baru ${ticketNo} dikirim ke divisi ${created.targetDepartmentCode} (target SLA ${slaHours} jam).`,
    );
  }

  function handleUpdateTicketMeta(payload: {
    ticketId: string;
    status: TicketStatus;
    assigneeId: string | null;
    erpRefNumber: string | null;
  }) {
    const pic = payload.assigneeId
      ? MOCK_TICKET_ASSIGNEES.find((p) => p.id === payload.assigneeId) ?? null
      : null;

    // TODO: connect to Server Action
    setTickets((prev) =>
      prev.map((ticket) =>
        ticket.id === payload.ticketId
          ? {
              ...ticket,
              status: payload.status,
              assigneeId: pic?.id ?? null,
              assigneeNik: pic?.nik ?? null,
              assigneeName: pic?.fullName ?? null,
              erpRefNumber: payload.erpRefNumber,
              resolvedAt:
                payload.status === "resolved"
                  ? (ticket.resolvedAt ?? MOCK_TICKET_REFERENCE_NOW)
                  : ticket.resolvedAt,
              closedAt:
                payload.status === "closed"
                  ? (ticket.closedAt ?? MOCK_TICKET_REFERENCE_NOW)
                  : ticket.closedAt,
              updatedAt: MOCK_TICKET_REFERENCE_NOW,
            }
          : ticket,
      ),
    );
    setFeedbackBanner("Status, PIC, dan referensi ERP tiket berhasil diperbarui.");
  }

  function handleAddComment(payload: {
    ticketId: string;
    body: string;
    attachmentFileName: string | null;
    attachmentSizeBytes: number | null;
  }) {
    // TODO: connect to Server Action
    setTickets((prev) =>
      prev.map((ticket) =>
        ticket.id === payload.ticketId
          ? {
              ...ticket,
              comments: [
                ...ticket.comments,
                {
                  id: `cmt-mock-${Date.now()}`,
                  ticketId: ticket.id,
                  authorId: actor.id,
                  authorNik: actor.nik,
                  authorName: actor.fullName,
                  authorDepartmentCode: "OPS",
                  body: payload.body,
                  attachmentFileName: payload.attachmentFileName,
                  attachmentSizeBytes: payload.attachmentSizeBytes,
                  createdAt: MOCK_TICKET_REFERENCE_NOW,
                },
              ],
              updatedAt: MOCK_TICKET_REFERENCE_NOW,
            }
          : ticket,
      ),
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="label-micro text-slate-600">
            Kolaborasi Operasional
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-slate-900">
            Tiket Antar Divisi
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pantau pelaporan problem (<span className="font-mono">TKT/YYYY/XXXX</span>),
            prioritas SLA, penugasan PIC, diskusi thread, dan referensi ERP.
          </p>
        </div>

        <Button onClick={() => setIsCreateOpen(true)}>
          <Plus size={18} weight="regular" aria-hidden="true" />
          <span>Buat Tiket Baru</span>
        </Button>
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

      {/* Ringkasan SLA */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="border-l-[3px] border-l-teal-700">
          <CardBody>
            <p className="label-micro text-slate-600">Tiket Aktif</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
              {summary.activeCount}
            </p>
            <p className="text-xs text-slate-600">Belum selesai/ditutup</p>
          </CardBody>
        </Card>

        <Card className="border-l-[3px] border-l-emerald-700">
          <CardBody>
            <p className="label-micro text-slate-600">Dalam SLA</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-800">
              {summary.onTrackCount}
            </p>
            <p className="text-xs text-slate-600">Sesuai target waktu</p>
          </CardBody>
        </Card>

        <Card className="border-l-[3px] border-l-amber-600">
          <CardBody>
            <p className="label-micro text-slate-600">Segera Jatuh Tempo</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-800">
              {summary.warningCount}
            </p>
            <p className="text-xs text-slate-600">Sisa &lt; 25% SLA</p>
          </CardBody>
        </Card>

        <Card className="border-l-[3px] border-l-red-700">
          <CardBody>
            <p className="label-micro text-slate-600">Lewat SLA</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-red-700">
              {summary.overdueCount}
            </p>
            <p className="text-xs text-slate-600">Perlu tindak lanjut segera</p>
          </CardBody>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <label htmlFor="tickets-search" className="sr-only">
            Cari tiket, judul, PIC, atau referensi ERP
          </label>
          <MagnifyingGlass
            size={18}
            weight="regular"
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            id="tickets-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari TKT/2026, ERP ref, PIC..."
            className="pl-10"
          />
        </div>

        <Select
          aria-label="Filter prioritas tiket"
          value={priorityFilter}
          onChange={(e) =>
            setPriorityFilter(e.target.value as TicketPriority | "all")
          }
        >
          <option value="all">Semua Prioritas</option>
          <option value="urgent">Darurat (4 jam)</option>
          <option value="high">Tinggi (24 jam)</option>
          <option value="medium">Normal (48 jam)</option>
          <option value="low">Rendah (120 jam)</option>
        </Select>

        <Select
          aria-label="Filter status SLA"
          value={slaFilter}
          onChange={(e) =>
            setSlaFilter(e.target.value as TicketSlaStatus | "all")
          }
        >
          <option value="all">Semua Status SLA</option>
          <option value="on_track">Dalam SLA</option>
          <option value="warning">Segera Jatuh Tempo</option>
          <option value="overdue">Lewat SLA</option>
        </Select>

        <Select
          aria-label="Filter divisi tujuan"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
        >
          <option value="all">Semua Divisi Tujuan</option>
          {MOCK_TICKET_DEPARTMENTS.map((dept) => (
            <option key={dept.id} value={dept.id}>
              {dept.name} ({dept.code})
            </option>
          ))}
        </Select>
      </div>

      {/* Data List */}
      <ResponsiveDataList
        items={filteredItems}
        keyExtractor={({ ticket }) => ticket.id}
        emptyState={
          <EmptyState
            icon={<Ticket size={36} weight="regular" />}
            title="Tidak ada tiket yang cocok"
            description="Ubah filter prioritas, SLA, atau divisi tujuan untuk melihat tiket lain."
            action={
              <Button size="sm" onClick={() => setIsCreateOpen(true)}>
                <Plus size={16} weight="regular" aria-hidden="true" />
                <span>Buat Tiket Baru</span>
              </Button>
            }
          />
        }
        columns={[
          {
            key: "ticketNo",
            header: "Tiket & ERP Ref",
            render: ({ ticket }) => (
              <div>
                <p className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                  {ticket.ticketNo}
                </p>
                {ticket.erpRefNumber ? (
                  <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-600">
                    {ticket.erpRefNumber}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Tanpa ref ERP
                  </p>
                )}
              </div>
            ),
          },
          {
            key: "title",
            header: "Masalah & Divisi Tujuan",
            render: ({ ticket }) => (
              <div className="max-w-sm">
                <p className="font-semibold text-slate-900">{ticket.title}</p>
                <p className="text-xs text-slate-600">
                  {ticket.sourceDepartmentCode} →{" "}
                  <strong>{ticket.targetDepartmentCode}</strong> ·{" "}
                  {TICKET_STATUS_LABELS[ticket.status]}
                </p>
              </div>
            ),
          },
          {
            key: "prioritySla",
            header: "Prioritas & SLA",
            render: ({ ticket, slaStatus }) => (
              <div className="space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge domain="ticketPriority" status={ticket.priority} />
                  <StatusBadge domain="ticketSla" status={slaStatus} />
                </div>
                <p className="font-mono text-[11px] tabular-nums text-slate-600">
                  Batas: {formatDateTimeWib(ticket.slaDueAt)}
                </p>
              </div>
            ),
          },
          {
            key: "pic",
            header: "PIC & Thread",
            render: ({ ticket }) => (
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {ticket.assigneeName ?? "Belum ditugaskan"}
                </p>
                {ticket.assigneeNik ? (
                  <p className="font-mono text-[11px] tabular-nums text-slate-600">
                    {ticket.assigneeNik}
                  </p>
                ) : null}
                <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-slate-600">
                  <ChatCircleText
                    size={13}
                    weight="regular"
                    aria-hidden="true"
                  />
                  <span>{ticket.comments.length} komentar</span>
                </p>
              </div>
            ),
          },
          {
            key: "actions",
            header: "Aksi",
            align: "right",
            render: ({ ticket }) => (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setSelectedTicketId(ticket.id)}
              >
                Detail & Diskusi
              </Button>
            ),
          },
        ]}
        renderMobileCard={({ ticket, slaStatus }) => (
          <div
            className={`rounded-lg border border-l-[3px] border-slate-200 bg-white p-4 ${SLA_CARD_ACCENT[slaStatus]}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className="font-mono text-xs font-semibold tabular-nums text-teal-700">
                {ticket.ticketNo}
              </span>
              <StatusBadge domain="ticketSla" status={slaStatus} />
            </div>

            <p className="mt-1.5 text-base font-semibold text-slate-900">
              {ticket.title}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {ticket.sourceDepartmentCode} →{" "}
              <strong>{ticket.targetDepartmentCode}</strong> ·{" "}
              {TICKET_STATUS_LABELS[ticket.status]}
            </p>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <StatusBadge domain="ticketPriority" status={ticket.priority} />
              {ticket.erpRefNumber ? (
                <span className="rounded-sm border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-800">
                  {ticket.erpRefNumber}
                </span>
              ) : null}
            </div>

            <dl className="mt-2.5 grid grid-cols-2 gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs">
              <div>
                <dt className="text-slate-500">PIC</dt>
                <dd className="font-semibold text-slate-900">
                  {ticket.assigneeName ?? "Belum ada"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Komentar</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {ticket.comments.length} balasan
                </dd>
              </div>
            </dl>

            <div className="mt-3 border-t border-slate-100 pt-3">
              <Button
                size="sm"
                variant="secondary"
                fullWidth
                onClick={() => setSelectedTicketId(ticket.id)}
              >
                <ChatCircleText
                  size={16}
                  weight="regular"
                  aria-hidden="true"
                />
                <span>Buka Detail & Diskusi</span>
              </Button>
            </div>
          </div>
        )}
      />

      <CreateTicketModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreateTicket={handleCreateTicket}
      />

      <TicketDetailDrawer
        open={Boolean(selectedTicket)}
        onClose={() => setSelectedTicketId(null)}
        ticket={selectedTicket}
        onUpdateTicketMeta={handleUpdateTicketMeta}
        onAddComment={handleAddComment}
      />
    </div>
  );
}
