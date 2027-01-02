"use client";

import { useState, type FormEvent } from "react";
import { UserSwitch } from "@phosphor-icons/react/ssr";
import { formatDateWib } from "@/shared/lib/format";
import {
  Button,
  ErrorSummary,
  FormField,
  Input,
  Modal,
  Select,
  type ErrorSummaryItem,
} from "@/shared/ui";
import { toWibDateString } from "@/features/approvals/helpers";
import type {
  ApproverDelegationRecord,
  DelegateCandidate,
} from "@/features/approvals/types";

export interface DelegationModalProps {
  open: boolean;
  onClose: () => void;
  delegations: readonly ApproverDelegationRecord[];
  candidates: readonly DelegateCandidate[];
  onCreateDelegation: (payload: {
    delegateId: string;
    startDate: string;
    endDate: string;
    reason?: string;
  }) => void;
  onRevokeDelegation: (delegationId: string) => void;
}

export function DelegationModal({
  open,
  onClose,
  delegations,
  candidates,
  onCreateDelegation,
  onRevokeDelegation,
}: DelegationModalProps) {
  const todayWib = toWibDateString();
  const [delegateId, setDelegateId] = useState(candidates[0]?.id ?? "");
  const [startDate, setStartDate] = useState(todayWib);
  const [endDate, setEndDate] = useState(todayWib);
  const [reason, setReason] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  const activeDelegations = delegations.filter((d) => d.isActive);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: ErrorSummaryItem[] = [];

    if (!delegateId) {
      const msg = "Pilih approver pengganti terlebih dahulu.";
      nextFieldErrors.delegateId = msg;
      nextSummary.push({ fieldId: "delegate-select", message: msg });
    }
    if (!startDate) {
      const msg = "Tanggal mulai delegasi wajib diisi.";
      nextFieldErrors.startDate = msg;
      nextSummary.push({ fieldId: "delegate-start", message: msg });
    }
    if (!endDate || (startDate && endDate < startDate)) {
      const msg =
        "Tanggal selesai delegasi harus sama atau setelah tanggal mulai.";
      nextFieldErrors.endDate = msg;
      nextSummary.push({ fieldId: "delegate-end", message: msg });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);
    if (nextSummary.length > 0) {
      return;
    }

    onCreateDelegation({
      delegateId,
      startDate,
      endDate,
      reason: reason.trim() || undefined,
    });
    setReason("");
    setFieldErrors({});
    setSummaryErrors([]);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Delegasi Approver Sementara (OOO)"
      description="Pindahkan kewenangan persetujuan tahap 1 selama Atasan sedang cuti atau dinas luar. Seluruh aksi tercatat atas nama Anda di audit log."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5">
        {/* Daftar Delegasi Aktif */}
        <section className="space-y-2">
          <h3 className="label-micro text-slate-600">
            Delegasi Aktif ({activeDelegations.length})
          </h3>
          {activeDelegations.length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs text-slate-600">
              Tidak ada delegasi approver yang sedang aktif.
            </p>
          ) : (
            <ul className="space-y-2">
              {activeDelegations.map((del) => (
                <li
                  key={del.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-l-[3px] border-slate-200 border-l-teal-700 bg-teal-50/40 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <UserSwitch
                        size={16}
                        weight="regular"
                        aria-hidden="true"
                        className="shrink-0 text-teal-700"
                      />
                      <span>
                        {del.leadName} → {del.delegateName} (
                        <span className="font-mono tabular-nums">
                          {del.delegateNik}
                        </span>
                        )
                      </span>
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-600">
                      {formatDateWib(del.startDate)} –{" "}
                      {formatDateWib(del.endDate)}
                    </p>
                    {del.reason ? (
                      <p className="mt-0.5 text-[11px] text-slate-700">
                        Alasan: {del.reason}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    type="button"
                    onClick={() => onRevokeDelegation(del.id)}
                  >
                    Nonaktifkan
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Form Delegasi Baru */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 border-t border-slate-200 pt-4"
        >
          <h3 className="font-heading text-sm font-semibold text-slate-900">
            Atur Delegasi Baru
          </h3>
          <ErrorSummary errors={summaryErrors} />

          <FormField
            id="delegate-select"
            label="Approver Pengganti"
            hint="Hanya karyawan aktif ber-role Lead, HR/GA, atau Admin."
            required
            error={fieldErrors.delegateId}
          >
            <Select
              id="delegate-select"
              value={delegateId}
              hasError={Boolean(fieldErrors.delegateId)}
              onChange={(e) => setDelegateId(e.target.value)}
              required
            >
              {candidates.map((cand) => (
                <option key={cand.id} value={cand.id}>
                  {cand.fullName} ({cand.nik}) — {cand.departmentCode} ·{" "}
                  {cand.roleLabel}
                </option>
              ))}
            </Select>
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id="delegate-start"
              label="Tanggal Mulai"
              required
              error={fieldErrors.startDate}
            >
              <Input
                id="delegate-start"
                type="date"
                value={startDate}
                hasError={Boolean(fieldErrors.startDate)}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </FormField>
            <FormField
              id="delegate-end"
              label="Tanggal Selesai"
              required
              error={fieldErrors.endDate}
            >
              <Input
                id="delegate-end"
                type="date"
                min={startDate}
                value={endDate}
                hasError={Boolean(fieldErrors.endDate)}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </FormField>
          </div>

          <FormField
            id="delegate-reason"
            label="Alasan Delegasi (Opsional)"
            hint="Contoh: Cuti tahunan, dinas luar cabang, atau pelatihan."
          >
            <Input
              id="delegate-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Cuti tahunan / Dinas luar operasional"
              maxLength={300}
            />
          </FormField>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Tutup
            </Button>
            <Button type="submit">Simpan Delegasi</Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
