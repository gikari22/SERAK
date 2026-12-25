"use client";

import { useState, type FormEvent } from "react";
import {
  Button,
  ErrorSummary,
  FormField,
  Modal,
  Textarea,
  type ErrorSummaryItem,
} from "@/shared/ui";
import type { ApprovalQueueItem } from "@/features/approvals/types";

export interface RejectRequestModalProps {
  open: boolean;
  onClose: () => void;
  item: ApprovalQueueItem | null;
  onConfirmReject: (requestId: string, reason: string) => void;
}

export function RejectRequestModal({
  open,
  onClose,
  item,
  onConfirmReject,
}: RejectRequestModalProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  if (!item) {
    return null;
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!item) {
      return;
    }

    if (reason.trim().length < 5) {
      const msg = "Alasan penolakan wajib diisi minimal 5 karakter.";
      setError(msg);
      setSummaryErrors([{ fieldId: "reject-reason-input", message: msg }]);
      return;
    }

    // TODO: connect to Server Action
    onConfirmReject(item.id, reason.trim());
    setReason("");
    setError("");
    setSummaryErrors([]);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Tolak Pengajuan (${item.requestNo})`}
      description={`${item.requesterName} (${item.requesterNik}) — ${item.summaryTitle}`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} />

        <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          <p className="font-mono font-semibold tabular-nums text-slate-900">
            {item.scheduleMono}
          </p>
          <p className="mt-1">{item.detailText}</p>
        </div>

        <FormField
          id="reject-reason-input"
          label="Alasan Penolakan (Wajib)"
          hint="Alasan ini akan dikirim langsung ke notifikasi pemohon."
          required
          error={error}
        >
          <Textarea
            id="reject-reason-input"
            value={reason}
            hasError={Boolean(error)}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Contoh: Jadwal bentrok dengan stok opname wajib divisi."
            rows={3}
            required
          />
        </FormField>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="danger">
            Konfirmasi Tolak
          </Button>
        </div>
      </form>
    </Modal>
  );
}
