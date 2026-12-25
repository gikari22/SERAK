"use client";

import { useActionState, useState } from "react";
import { Warning } from "@phosphor-icons/react/ssr";
import {
  Button,
  ErrorSummary,
  FormField,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/shared/ui";
import { changeEmployeeStatusAction } from "@/features/employees/actions";
import type {
  ApproverOption,
  EmployeeActionState,
  OffboardingWorkloadSummary,
} from "@/features/employees/types";

const INITIAL_STATE: EmployeeActionState = {};

export function OffboardingModal({
  open,
  onClose,
  employeeId,
  employeeName,
  workload,
  replacementCandidates,
}: {
  open: boolean;
  onClose: () => void;
  employeeId: string;
  employeeName: string;
  workload: OffboardingWorkloadSummary;
  replacementCandidates: ApproverOption[];
}) {
  const [targetStatus, setTargetStatus] = useState<
    "frozen" | "resigned" | "terminated"
  >("frozen");
  const boundAction = changeEmployeeStatusAction.bind(null, employeeId);

  const [state, formAction, isPending] = useActionState(
    async (prev: EmployeeActionState, formData: FormData) => {
      const result = await boundAction(prev, formData);
      if (result.success) {
        onClose();
      }
      return result;
    },
    INITIAL_STATE,
  );

  const requiresReassign =
    workload.pendingLeadApprovalsCount > 0 ||
    workload.directSubordinatesCount > 0 ||
    workload.assignedOpenTicketsCount > 0;
  const isExit = targetStatus === "resigned" || targetStatus === "terminated";
  const blockedByAssets = isExit && workload.activeAssetLoansCount > 0;
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Bekukan / Nonaktifkan ${employeeName}`}
      description="Zero hard-delete: seluruh riwayat transaksi disimpan utuh dan sesi login langsung dicabut."
      maxWidthClass="max-w-xl"
    >
      <form action={formAction} noValidate className="space-y-4">
        <ErrorSummary errors={state.error ? [{ message: state.error }] : []} />

        {/* Offboarding Guard Summary */}
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <Warning size={18} weight="regular" aria-hidden="true" />
            <span>Ringkasan Tanggungan Aktif (Offboarding Guard)</span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              Pinjaman aset aktif/terlambat:{" "}
              <strong className="font-mono">{workload.activeAssetLoansCount}</strong>
              {blockedByAssets ? " (wajib dikembalikan sebelum resign/PHK)" : ""}
            </li>
            <li>
              Pengajuan pribadi aktif:{" "}
              <strong className="font-mono">{workload.pendingOwnRequestsCount}</strong>
            </li>
            <li>
              Antrean approval Lead:{" "}
              <strong className="font-mono">{workload.pendingLeadApprovalsCount}</strong>
            </li>
            <li>
              Bawahan langsung aktif:{" "}
              <strong className="font-mono">{workload.directSubordinatesCount}</strong>
            </li>
            <li>
              Tiket aktif ditugaskan:{" "}
              <strong className="font-mono">{workload.assignedOpenTicketsCount}</strong>
            </li>
          </ul>
        </div>

        <FormField id="ob-status" label="Status Tujuan" required>
          <Select
            id="ob-status"
            name="targetStatus"
            value={targetStatus}
            onChange={(e) =>
              setTargetStatus(
                e.target.value as "frozen" | "resigned" | "terminated",
              )
            }
          >
            <option value="frozen">Dibekukan Sementara (Frozen)</option>
            <option value="resigned">Mengundurkan Diri (Resigned)</option>
            <option value="terminated">Diberhentikan / PHK (Terminated)</option>
          </Select>
        </FormField>

        {isExit ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField id="ob-date" label="Tanggal Keluar" required>
              <Input
                id="ob-date"
                name="exitDate"
                type="date"
                defaultValue={todayIso}
                required
              />
            </FormField>
            <FormField id="ob-rehire" label="Rekomendasi Rehire" required>
              <Select id="ob-rehire" name="rehireEligible" defaultValue="review">
                <option value="eligible">Direkomendasikan (Eligible)</option>
                <option value="review">Perlu Tinjauan (Review)</option>
                <option value="not_eligible">
                  Tidak Direkomendasikan (Not Eligible)
                </option>
              </Select>
            </FormField>
          </div>
        ) : null}

        {requiresReassign ? (
          <FormField
            id="ob-reassign"
            label="Alihkan Tanggungan ke Pengganti"
            hint="Wajib diisi agar antrean approval, bawahan, dan tiket terbuka tidak menggantung"
            required
          >
            <Select id="ob-reassign" name="reassignToEmployeeId" required>
              <option value="">-- Pilih karyawan pengganti aktif --</option>
              {replacementCandidates.map((cand) => (
                <option key={cand.id} value={cand.id}>
                  {cand.fullName} ({cand.nik}) — {cand.departmentName}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}

        {workload.pendingOwnRequestsCount > 0 ? (
          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900">
            <input
              type="checkbox"
              name="autoCancelPendingRequests"
              className="h-5 w-5 accent-teal-700"
              required
            />
            <span>
              Batalkan otomatis {workload.pendingOwnRequestsCount} pengajuan
              pribadi yang masih menunggu.
            </span>
          </label>
        ) : null}

        <FormField id="ob-reason" label="Alasan Perubahan Status" required>
          <Textarea
            id="ob-reason"
            name="exitReason"
            placeholder="Jelaskan alasan pembekuan / keluar..."
            required
          />
        </FormField>

        <FormField
          id="ob-notes"
          label="Catatan Tambahan HR (Privat)"
        >
          <Textarea id="ob-notes" name="hrNotes" rows={2} />
        </FormField>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            variant="danger"
            disabled={blockedByAssets}
            isLoading={isPending}
            loadingText="Memproses..."
          >
            {isExit ? "Proses Offboarding & Cabut Sesi" : "Bekukan Akun & Cabut Sesi"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
