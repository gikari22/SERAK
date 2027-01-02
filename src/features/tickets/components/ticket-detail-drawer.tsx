"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ChatCircleText,
  Check,
  ClockCounterClockwise,
  Copy,
  MapPin,
  Paperclip,
  PaperPlaneRight,
  Trash,
  UploadSimple,
  Wrench,
} from "@phosphor-icons/react/ssr";
import type { UserRole } from "@/shared/constants/roles";
import { formatDateTimeWib } from "@/shared/lib/format";
import {
  Button,
  Drawer,
  ErrorSummary,
  FormField,
  Input,
  Select,
  StatusBadge,
  Textarea,
  type ErrorSummaryItem,
} from "@/shared/ui";
import { RecordChatter } from "@/features/chatter/components/record-chatter";
import { useEnabledModules } from "@/features/feature-flags/context";
import { formatFileSize } from "@/features/requests/mock-data";
import {
  computeTicketSlaStatus,
  MAX_TICKET_ATTACHMENT_BYTES,
  TICKET_STATUS_LABELS,
} from "@/features/tickets/mock-data";
import type {
  TicketAssigneeOption,
  TicketItem,
  TicketStatus,
} from "@/features/tickets/types";

const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".pdf"];
const BARCODE_WEIGHTS = [2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2, 1, 2, 1, 3];

export interface TicketDetailDrawerProps {
  open: boolean;
  onClose: () => void;
  ticket: TicketItem | null;
  actorRole: UserRole;
  assignees: TicketAssigneeOption[];
  onUpdateTicketMeta: (payload: {
    ticketId: string;
    status: TicketStatus;
    assigneeId: string | null;
    erpRefNumber: string | null;
  }) => void | Promise<void>;
  onAddComment: (payload: {
    ticketId: string;
    body: string;
    attachmentFileName: string | null;
    attachmentSizeBytes: number | null;
  }) => void | Promise<void>;
}

export function TicketDetailDrawer({
  open,
  onClose,
  ticket,
  actorRole,
  assignees,
  onUpdateTicketMeta,
  onAddComment,
}: TicketDetailDrawerProps) {
  const { chatter: chatterEnabled } = useEnabledModules();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<"comments" | "chatter">(
    "comments",
  );
  const [status, setStatus] = useState<TicketStatus>("open");
  const [assigneeId, setAssigneeId] = useState("");
  const [erpRef, setErpRef] = useState("");
  const [copied, setCopied] = useState(false);

  const [commentBody, setCommentBody] = useState("");
  const [commentFile, setCommentFile] = useState<{
    name: string;
    size: number;
  } | null>(null);
  const [commentError, setCommentError] = useState("");
  const [commentSummary, setCommentSummary] = useState<ErrorSummaryItem[]>([]);

  useEffect(() => {
    if (!ticket) return;
    setActiveTab("comments");
    setStatus(ticket.status);
    setAssigneeId(ticket.assigneeId ?? "");
    setErpRef(ticket.erpRefNumber ?? "");
    setCopied(false);
    setCommentBody("");
    setCommentFile(null);
    setCommentError("");
    setCommentSummary([]);
  }, [ticket]);

  if (!ticket) {
    return null;
  }

  const slaStatus = computeTicketSlaStatus({
    createdAt: ticket.createdAt,
    slaDueAt: ticket.slaDueAt,
    resolvedAt: ticket.resolvedAt,
    closedAt: ticket.closedAt,
    status: ticket.status,
  });

  function handleCopyTicketNo() {
    if (!ticket) return;
    navigator.clipboard?.writeText(ticket.ticketNo).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleSaveMeta(event: FormEvent) {
    event.preventDefault();
    if (!ticket) return;
    onUpdateTicketMeta({
      ticketId: ticket.id,
      status,
      assigneeId: assigneeId || null,
      erpRefNumber: erpRef.trim() ? erpRef.trim().toUpperCase() : null,
    });
  }

  function handleFileChange(file: File | undefined) {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setCommentError("Lampiran komentar harus JPG, PNG, WEBP, atau PDF.");
      setCommentFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > MAX_TICKET_ATTACHMENT_BYTES) {
      setCommentError(
        `Ukuran file ${formatFileSize(file.size)} melebihi batas 5 MB.`,
      );
      setCommentFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setCommentError("");
    setCommentFile({ name: file.name, size: file.size });
  }

  function handleSubmitComment(event: FormEvent) {
    event.preventDefault();
    if (!ticket) return;

    if (commentBody.trim().length < 2) {
      const msg = "Isi balasan komentar terlebih dahulu.";
      setCommentError(msg);
      setCommentSummary([{ fieldId: "tkt-reply-body", message: msg }]);
      return;
    }

    onAddComment({
      ticketId: ticket.id,
      body: commentBody.trim(),
      attachmentFileName: commentFile?.name ?? null,
      attachmentSizeBytes: commentFile?.size ?? null,
    });
    setCommentBody("");
    setCommentFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setCommentError("");
    setCommentSummary([]);
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={ticket.title}
      subtitle={`${ticket.sourceDepartmentCode} → ${ticket.targetDepartmentName} (${ticket.targetDepartmentCode}) · ${ticket.category}`}
      headerMeta={
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-bold tabular-nums text-teal-700">
            {ticket.ticketNo}
          </span>
          <StatusBadge domain="ticketPriority" status={ticket.priority} />
          <StatusBadge domain="ticketSla" status={slaStatus} />
        </div>
      }
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-6">
        {/* Boarding-Pass / Work-Order Ticket Stub */}
        <section className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-xs">
          {/* Header gelap Dr. Doom Green */}
          <div className="bg-[#0E3B2C] px-4 py-3.5 text-white">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] tracking-[0.16em] text-emerald-200/80 uppercase">
                  SERAK WORK-ORDER PASS
                </p>
                <div className="mt-1 flex items-center gap-2.5 font-mono text-xl font-bold tracking-tight tabular-nums">
                  <span>{ticket.sourceDepartmentCode}</span>
                  <ArrowRight
                    size={18}
                    weight="bold"
                    aria-hidden="true"
                    className="text-amber-400"
                  />
                  <span>{ticket.targetDepartmentCode}</span>
                </div>
              </div>

              <div className="text-right">
                <button
                  type="button"
                  onClick={handleCopyTicketNo}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-emerald-400/35 bg-white/10 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-white transition-colors hover:bg-white/20"
                  title="Salin nomor tiket"
                >
                  <span>{ticket.ticketNo}</span>
                  {copied ? (
                    <Check size={13} weight="bold" aria-hidden="true" />
                  ) : (
                    <Copy size={13} weight="regular" aria-hidden="true" />
                  )}
                </button>
                <p className="mt-1 text-[11px] text-emerald-100/80">
                  {ticket.category}
                </p>
              </div>
            </div>
          </div>

          {/* Perforated tear line dengan notch kiri-kanan */}
          <div className="relative flex items-center bg-slate-50">
            <span
              aria-hidden="true"
              className="-ml-2.5 h-5 w-5 rounded-full border border-slate-300 bg-white"
            />
            <div className="mx-1 flex-1 border-t-2 border-dashed border-slate-300" />
            <span
              aria-hidden="true"
              className="-mr-2.5 h-5 w-5 rounded-full border border-slate-300 bg-white"
            />
          </div>

          {/* Body stub */}
          <div className="space-y-4 bg-slate-50/70 p-4 text-sm">
            {ticket.linkedAsset ? (
              <div className="rounded-md border border-l-[3px] border-teal-300 border-l-teal-700 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-800">
                    <Wrench size={14} weight="regular" aria-hidden="true" />
                    <span>Aset Tertaut</span>
                  </div>
                  <StatusBadge
                    domain="asset"
                    status={ticket.linkedAsset.status}
                  />
                </div>
                <p className="mt-1 font-semibold text-slate-900">
                  <span className="font-mono text-xs text-teal-800">
                    {ticket.linkedAsset.assetCode}
                  </span>{" "}
                  · {ticket.linkedAsset.name}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-600">
                  <MapPin size={13} weight="regular" aria-hidden="true" />
                  <span>
                    {ticket.linkedAsset.location ?? "Lokasi belum dicatat"}
                  </span>
                </p>
              </div>
            ) : null}

            <p className="whitespace-pre-line leading-relaxed text-slate-800">
              {ticket.description}
            </p>

            <dl className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 text-xs sm:grid-cols-4">
              <div>
                <dt className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">
                  Pelapor
                </dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {ticket.reporterName}
                </dd>
                <dd className="font-mono text-[11px] tabular-nums text-slate-500">
                  {ticket.reporterNik}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">
                  PIC Ditugaskan
                </dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {ticket.assigneeName ?? "Belum ada"}
                </dd>
                {ticket.assigneeNik ? (
                  <dd className="font-mono text-[11px] tabular-nums text-slate-500">
                    {ticket.assigneeNik}
                  </dd>
                ) : null}
              </div>

              <div>
                <dt className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">
                  Batas SLA
                </dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                  {formatDateTimeWib(ticket.slaDueAt)}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">
                  Status / ERP
                </dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {TICKET_STATUS_LABELS[ticket.status]}
                </dd>
                <dd className="font-mono text-[11px] tabular-nums text-teal-700">
                  {ticket.erpRefNumber ?? "Tanpa ERP Ref"}
                </dd>
              </div>
            </dl>

            {/* Footer stub + strip barcode */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-slate-300 pt-3">
              <span className="font-mono text-[10px] tabular-nums text-slate-500">
                DIBUAT: {formatDateTimeWib(ticket.createdAt)}
              </span>
              <div
                aria-hidden="true"
                className="flex h-6 items-end gap-[2px] opacity-75"
              >
                {BARCODE_WEIGHTS.map((w, idx) => (
                  <span
                    key={idx}
                    className="h-full bg-slate-800"
                    style={{ width: `${w}px` }}
                  />
                ))}
              </div>
            </div>

            {ticket.attachmentFileName ? (
              <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs">
                <Paperclip
                  size={16}
                  weight="regular"
                  aria-hidden="true"
                  className="shrink-0 text-teal-700"
                />
                <span className="truncate font-mono font-semibold text-slate-900">
                  {ticket.attachmentFileName}
                </span>
                <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums text-slate-500">
                  {formatFileSize(ticket.attachmentSizeBytes)}
                </span>
              </div>
            ) : null}
          </div>
        </section>

        {/* Update Status & PIC */}
        <form
          onSubmit={handleSaveMeta}
          className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
        >
          <h3 className="label-micro text-slate-700">
            Ubah Status, PIC & Referensi ERP
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField id="tkt-detail-status" label="Status">
              <Select
                id="tkt-detail-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TicketStatus)}
              >
                {(Object.keys(TICKET_STATUS_LABELS) as TicketStatus[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {TICKET_STATUS_LABELS[key]}
                    </option>
                  ),
                )}
              </Select>
            </FormField>

            <FormField id="tkt-detail-pic" label="PIC / Assignee">
              <Select
                id="tkt-detail-pic"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
              >
                <option value="">-- Belum ditugaskan --</option>
                {assignees.map((pic) => (
                  <option key={pic.id} value={pic.id}>
                    {pic.fullName} ({pic.departmentCode})
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id="tkt-detail-erp" label="Ref. ERP">
              <Input
                id="tkt-detail-erp"
                value={erpRef}
                onChange={(e) => setErpRef(e.target.value)}
                placeholder="PO/PR/MO..."
                className="font-mono uppercase"
              />
            </FormField>
          </div>
          <div className="flex justify-end">
            <Button size="sm" type="submit" variant="secondary">
              Simpan Perubahan Tiket
            </Button>
          </div>
        </form>

        {/* Sub-Tabs: Thread Komentar vs Activity Log & Chatter */}
        {chatterEnabled ? (
          <div
            role="tablist"
            aria-label="Diskusi dan log aktivitas tiket"
            className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "comments"}
              onClick={() => setActiveTab("comments")}
              className={[
                "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3.5 text-sm font-semibold transition-colors",
                activeTab === "comments"
                  ? "border-teal-700 bg-teal-700 text-white"
                  : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
              ].join(" ")}
            >
              <ChatCircleText size={18} weight="regular" aria-hidden="true" />
              <span>Thread Komentar</span>
              <span className="font-mono text-xs tabular-nums opacity-85">
                ({ticket.comments.length})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "chatter"}
              onClick={() => setActiveTab("chatter")}
              className={[
                "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3.5 text-sm font-semibold transition-colors",
                activeTab === "chatter"
                  ? "border-teal-700 bg-teal-700 text-white"
                  : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
              ].join(" ")}
            >
              <ClockCounterClockwise
                size={18}
                weight="regular"
                aria-hidden="true"
              />
              <span>Activity Log & Chatter</span>
            </button>
          </div>
        ) : null}

        {!chatterEnabled || activeTab === "comments" ? (
          /* Thread Komentar */
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <ChatCircleText
                size={18}
                weight="regular"
                aria-hidden="true"
                className="text-teal-700"
              />
              <h3 className="font-heading text-base font-semibold text-slate-900">
                Thread Komentar ({ticket.comments.length})
              </h3>
            </div>

            {ticket.comments.length === 0 ? (
              <p className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-600">
                Belum ada balasan komentar. Tambahkan pembaruan progres di
                bawah.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {ticket.comments.map((comment) => (
                  <li
                    key={comment.id}
                    className="rounded-lg border border-l-[3px] border-slate-200 border-l-teal-700 bg-white p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        {comment.authorName}{" "}
                        <span className="font-mono font-normal tabular-nums text-slate-600">
                          ({comment.authorNik} · {comment.authorDepartmentCode})
                        </span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500">
                        {formatDateTimeWib(comment.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-slate-800">
                      {comment.body}
                    </p>
                    {comment.attachmentFileName ? (
                      <div className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-sm border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs">
                        <Paperclip
                          size={14}
                          weight="regular"
                          aria-hidden="true"
                          className="shrink-0 text-teal-700"
                        />
                        <span className="truncate font-mono font-medium text-slate-900">
                          {comment.attachmentFileName}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500">
                          {formatFileSize(comment.attachmentSizeBytes)}
                        </span>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {/* Form Balas Komentar */}
            <form
              onSubmit={handleSubmitComment}
              noValidate
              className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
            >
              <ErrorSummary errors={commentSummary} />
              <FormField
                id="tkt-reply-body"
                label="Balas Komentar"
                error={commentError}
              >
                <Textarea
                  id="tkt-reply-body"
                  value={commentBody}
                  hasError={Boolean(commentError)}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Tulis update progres, hasil pengecekan, atau konfirmasi penyelesaian..."
                  rows={3}
                />
              </FormField>

              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
                className="sr-only"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                {commentFile ? (
                  <div className="flex min-w-0 items-center gap-2 rounded-md border border-teal-300 bg-white px-2.5 py-1.5 text-xs">
                    <Paperclip
                      size={14}
                      weight="regular"
                      aria-hidden="true"
                      className="shrink-0 text-teal-700"
                    />
                    <span className="max-w-44 truncate font-mono font-medium text-slate-900">
                      {commentFile.name}
                    </span>
                    <button
                      type="button"
                      aria-label="Hapus lampiran komentar"
                      onClick={() => {
                        setCommentFile(null);
                        if (fileInputRef.current)
                          fileInputRef.current.value = "";
                      }}
                      className="inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center rounded-sm text-slate-600 hover:bg-slate-100 hover:text-red-700"
                    >
                      <Trash size={14} weight="regular" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    type="button"
                    variant="secondary"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadSimple
                      size={16}
                      weight="regular"
                      aria-hidden="true"
                    />
                    <span>Lampiran Foto</span>
                  </Button>
                )}

                <Button size="sm" type="submit">
                  <PaperPlaneRight
                    size={16}
                    weight="regular"
                    aria-hidden="true"
                  />
                  <span>Kirim Balasan</span>
                </Button>
              </div>
            </form>
          </section>
        ) : (
          <RecordChatter
            entityType="ticket"
            entityId={ticket.id}
            actorRole={actorRole}
          />
        )}
      </div>
    </Drawer>
  );
}