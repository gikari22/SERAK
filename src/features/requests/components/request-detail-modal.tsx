"use client";

import type { ReactNode } from "react";
import { Paperclip, WarningCircle } from "@phosphor-icons/react/ssr";
import { formatDateTimeWib, formatDateWib } from "@/shared/lib/format";
import { Button, Modal, StatusBadge } from "@/shared/ui";
import {
  ATTENDANCE_ISSUE_LABELS,
  formatFileSize,
  LEAVE_SUBTYPE_LABELS,
  PERMIT_CATEGORY_LABELS,
  REQUEST_TYPE_LABELS,
} from "@/features/requests/mock-data";
import type { HrRequestItem } from "@/features/requests/types";

export interface RequestDetailModalProps {
  open: boolean;
  onClose: () => void;
  request: HrRequestItem | null;
  onCancelRequest: (requestId: string) => void;
  chatter?: ReactNode;
}

export function RequestDetailModal({
  open,
  onClose,
  request,
  onCancelRequest,
  chatter,
}: RequestDetailModalProps) {
  if (!request) {
    return null;
  }

  const canCancel =
    request.status === "waiting_lead" || request.status === "draft";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Detail Pengajuan (${request.requestNo})`}
      description={`${REQUEST_TYPE_LABELS[request.type]} · ${request.departmentName}`}
      maxWidthClass="max-w-2xl"
      footer={
        <>
          {canCancel ? (
            <Button
              variant="danger"
              onClick={() => {
                // TODO: connect to Server Action
                onCancelRequest(request.id);
                onClose();
              }}
            >
              Batalkan Pengajuan
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge domain="approval" status={request.status} />
          {request.escalatedFromLead ? (
            <StatusBadge domain="escalation" status="escalated" />
          ) : request.isNearDeadline ? (
            <StatusBadge domain="escalation" status="warning" />
          ) : null}
        </div>

        {/* Payload Detail */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
          <dl className="space-y-2">
            {request.payload.kind === "leave" ? (
              <>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Kategori Cuti</dt>
                  <dd className="font-semibold text-slate-900">
                    {LEAVE_SUBTYPE_LABELS[request.payload.leaveSubtype]}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Tanggal</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatDateWib(request.payload.startDate)} –{" "}
                    {formatDateWib(request.payload.endDate)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Durasi</dt>
                  <dd className="font-mono font-semibold tabular-nums text-teal-700">
                    {request.payload.durationDays} hari
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-600">Alasan</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {request.payload.reason}
                  </dd>
                </div>
              </>
            ) : null}

            {request.payload.kind === "permit" ? (
              <>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Kategori Izin</dt>
                  <dd className="font-semibold text-slate-900">
                    {PERMIT_CATEGORY_LABELS[request.payload.permitCategory]}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Tanggal & Jam</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatDateWib(request.payload.date)} ·{" "}
                    {request.payload.startTime}–{request.payload.endTime}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-600">Alasan</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {request.payload.reason}
                  </dd>
                </div>
              </>
            ) : null}

            {request.payload.kind === "overtime" ? (
              <>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Mode SPL</dt>
                  <dd className="font-semibold capitalize text-slate-900">
                    {request.payload.mode}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Jadwal</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatDateWib(request.payload.date)} ·{" "}
                    {request.payload.startTime}–{request.payload.endTime}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Durasi</dt>
                  <dd className="font-mono font-semibold tabular-nums text-teal-700">
                    {request.payload.durationHours} jam
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-600">Deskripsi Pekerjaan</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {request.payload.workDescription}
                  </dd>
                </div>
              </>
            ) : null}

            {request.payload.kind === "attendance_fix" ? (
              <>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Kendala</dt>
                  <dd className="font-semibold text-slate-900">
                    {ATTENDANCE_ISSUE_LABELS[request.payload.issueCategory]}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Tanggal</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatDateWib(request.payload.date)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Jam Seharusnya</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-900">
                    {request.payload.expectedClockIn} –{" "}
                    {request.payload.expectedClockOut}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-600">Alasan</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {request.payload.reason}
                  </dd>
                </div>
              </>
            ) : null}
          </dl>
        </div>

        {/* Lampiran */}
        {request.attachmentFileName ? (
          <div className="flex items-center gap-2.5 rounded-md border border-slate-200 bg-white px-3 py-2.5 text-xs">
            <Paperclip
              size={18}
              weight="regular"
              aria-hidden="true"
              className="shrink-0 text-teal-700"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono font-semibold text-slate-900">
                {request.attachmentFileName}
              </p>
              <p className="font-mono text-[11px] tabular-nums text-slate-500">
                {formatFileSize(request.attachmentSizeBytes)} · Tersimpan privat
              </p>
            </div>
          </div>
        ) : null}

        {/* Alasan Penolakan */}
        {request.rejectReason ? (
          <div className="flex items-start gap-2 rounded-md border border-l-[3px] border-red-300 border-l-red-600 bg-red-50 p-3 text-sm text-red-900">
            <WarningCircle
              size={18}
              weight="regular"
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-red-700"
            />
            <div>
              <p className="font-semibold">Alasan Penolakan</p>
              <p className="mt-0.5 text-xs leading-relaxed">
                {request.rejectReason}
              </p>
            </div>
          </div>
        ) : null}

        {/* Timeline 2 Lapis */}
        <div>
          <h3 className="label-micro mb-2 text-slate-600">
            Jejak Persetujuan 2 Lapis
          </h3>
          <ol className="space-y-2">
            {request.approvalHistory.map((step) => (
              <li
                key={step.id}
                className="rounded-md border border-slate-200 bg-white p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    Tahap {step.stepLevel} · {step.actorName}{" "}
                    <span className="font-normal text-slate-600">
                      ({step.actorRoleLabel})
                    </span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    {formatDateTimeWib(step.createdAt)}
                  </span>
                </div>
                {step.note ? (
                  <p className="mt-1 text-slate-700">{step.note}</p>
                ) : null}
              </li>
            ))}
          </ol>
        </div>

        {chatter ? (
          <div className="border-t border-slate-200 pt-4">{chatter}</div>
        ) : null}
      </div>
    </Modal>
  );
}
