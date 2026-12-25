"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ChatCircleText,
  Paperclip,
  PaperPlaneRight,
  Trash,
  UploadSimple,
} from "@phosphor-icons/react/ssr";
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
import { formatFileSize } from "@/features/requests/mock-data";
import {
  computeTicketSlaStatus,
  MAX_TICKET_ATTACHMENT_BYTES,
  MOCK_TICKET_ASSIGNEES,
  TICKET_STATUS_LABELS,
} from "@/features/tickets/mock-data";
import type { TicketItem, TicketStatus } from "@/features/tickets/types";

const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".pdf"];

export interface TicketDetailDrawerProps {
  open: boolean;
  onClose: () => void;
  ticket: TicketItem | null;
  onUpdateTicketMeta: (payload: {
    ticketId: string;
    status: TicketStatus;
    assigneeId: string | null;
    erpRefNumber: string | null;
  }) => void;
  onAddComment: (payload: {
    ticketId: string;
    body: string;
    attachmentFileName: string | null;
    attachmentSizeBytes: number | null;
  }) => void;
}

export function TicketDetailDrawer({
  open,
  onClose,
  ticket,
  onUpdateTicketMeta,
  onAddComment,
}: TicketDetailDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [status, setStatus] = useState<TicketStatus>("open");
  const [assigneeId, setAssigneeId] = useState("");
  const [erpRef, setErpRef] = useState("");

  const [commentBody, setCommentBody] = useState("");
  const [commentFile, setCommentFile] = useState<{
    name: string;
    size: number;
  } | null>(null);
  const [commentError, setCommentError] = useState("");
  const [commentSummary, setCommentSummary] = useState<ErrorSummaryItem[]>([]);

  useEffect(() => {
    if (!ticket) return;
    setStatus(ticket.status);
    setAssigneeId(ticket.assigneeId ?? "");
    setErpRef(ticket.erpRefNumber ?? "");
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

  function handleSaveMeta(event: FormEvent) {
    event.preventDefault();
    if (!ticket) return;
    // TODO: connect to Server Action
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

    // TODO: connect to Server Action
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
        {/* Ringkasan Masalah */}
        <section className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
          <p className="leading-relaxed text-slate-800">{ticket.description}</p>
          <dl className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Pelapor</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {ticket.reporterName} (
                <span className="font-mono tabular-nums">
                  {ticket.reporterNik}
                </span>
                )
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Target SLA</dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                {formatDateTimeWib(ticket.slaDueAt)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Status Operasional</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {TICKET_STATUS_LABELS[ticket.status]}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Referensi ERP</dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-teal-700">
                {ticket.erpRefNumber ?? "-"}
              </dd>
            </div>
          </dl>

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
                {MOCK_TICKET_ASSIGNEES.map((pic) => (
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

        {/* Thread Komentar */}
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
              Belum ada balasan komentar. Tambahkan pembaruan progres di bawah.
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
                      if (fileInputRef.current) fileInputRef.current.value = "";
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
      </div>
    </Drawer>
  );
}
