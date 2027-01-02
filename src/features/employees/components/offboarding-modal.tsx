"use client";

import { useActionState, useState } from "react";
import {
  CheckCircle,
  ClipboardText,
  MapPin,
  Package,
  Warning,
} from "@phosphor-icons/react/ssr";
import { formatDateWib } from "@/shared/lib/format";
import {
  Button,
  ErrorSummary,
  FormField,
  Input,
  Modal,
  Select,
  StatusBadge,
  Textarea,
} from "@/shared/ui";
import { changeEmployeeStatusAction } from "@/features/employees/actions";
import type {
  ApproverOption,
  EmployeeActionState,
  EmployeeOffboardingClearance,
  OffboardingWorkloadSummary,
} from "@/features/employees/types";

const INITIAL_STATE: EmployeeActionState = {};

export function OffboardingModal({
  open,
  onClose,
  employeeId,
  employeeName,
  workload,
  clearance,
  replacementCandidates,
}: {
  open: boolean;
  onClose: () => void;
  employeeId: string;
  employeeName: string;
  workload: OffboardingWorkloadSummary;
  clearance: EmployeeOffboardingClearance;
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
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <Warning size={18} weight="regular" aria-hidden="true" />
            <span>Ringkasan Tanggungan Aktif (Offboarding Guard)</span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              Pinjaman aset pool aktif/terlambat:{" "}
              <strong className="font-mono">
                {workload.activeAssetLoansCount}
              </strong>
              {blockedByAssets
                ? " (wajib dikembalikan sebelum resign/PHK)"
                : ""}
            </li>
            <li>
              Inventaris permanen PIC Karyawan:{" "}
              <strong className="font-mono">
                {clearance.permanentAssets.length}
              </strong>
            </li>
            <li>
              Pengajuan pribadi aktif:{" "}
              <strong className="font-mono">
                {workload.pendingOwnRequestsCount}
              </strong>
            </li>
            <li>
              Antrean approval Lead:{" "}
              <strong className="font-mono">
                {workload.pendingLeadApprovalsCount}
              </strong>
            </li>
            <li>
              Bawahan langsung aktif:{" "}
              <strong className="font-mono">
                {workload.directSubordinatesCount}
              </strong>
            </li>
            <li>
              Tiket aktif ditugaskan:{" "}
              <strong className="font-mono">
                {workload.assignedOpenTicketsCount}
              </strong>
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

        {/* Clearance Checklist Aset (tampil saat Resigned / Terminated) */}
        {isExit ? (
          <div className="space-y-3 rounded-lg border border-slate-300 bg-slate-50 p-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <ClipboardText size={18} weight="regular" aria-hidden="true" />
                <span>Clearance Checklist Aset</span>
              </div>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">
                {clearance.totalClearanceItems} item
              </span>
            </div>

            {clearance.totalClearanceItems === 0 ? (
              <div className="flex items-center gap-2 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
                <CheckCircle
                  size={16}
                  weight="regular"
                  aria-hidden="true"
                  className="shrink-0 text-emerald-700"
                />
                <span>
                  Tidak ada tanggungan inventaris permanen maupun pinjaman aset
                  aktif.
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                {clearance.permanentAssets.length > 0 ? (
                  <div className="space-y-2">
                    <p className="label-micro text-slate-600">
                      Inventaris Permanen Milik Karyawan (
                      {clearance.permanentAssets.length})
                    </p>
                    <ul className="space-y-1.5">
                      {clearance.permanentAssets.map((asset) => (
                        <li
                          key={asset.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">
                              <span className="font-mono text-teal-800">
                                {asset.code}
                              </span>{" "}
                              · {asset.name}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1 text-slate-600">
                              <MapPin
                                size={12}
                                weight="regular"
                                aria-hidden="true"
                              />
                              <span>{asset.location ?? "Lokasi belum dicatat"}</span>
                            </p>
                          </div>
                          <span className="rounded border border-teal-300 bg-teal-50 px-2 py-0.5 font-semibold text-teal-900">
                            PIC Karyawan
                          </span>
                        </li>
                      ))}
                    </ul>

                    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-teal-300 bg-teal-50 px-3 py-2 text-sm font-medium text-teal-950">
                      <input
                        type="checkbox"
                        name="pullPermanentInventoryToWarehouse"
                        className="h-5 w-5 accent-teal-700"
                      />
                      <span>
                        Tarik semua inventaris permanen ke gudang saat proses
                        offboarding
                      </span>
                    </label>
                  </div>
                ) : null}

                {clearance.activeLoans.length > 0 ? (
                  <div className="space-y-2">
                    <p className="label-micro text-red-700">
                      Pinjaman Aset Pool Aktif / Terlambat (
                      {clearance.activeLoans.length}) — Wajib Dikembalikan
                    </p>
                    <ul className="space-y-1.5">
                      {clearance.activeLoans.map((loan) => (
                        <li
                          key={loan.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50/70 px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">
                              <Package
                                size={13}
                                weight="regular"
                                aria-hidden="true"
                                className="mr-1 inline"
                              />
                              <span className="font-mono text-red-800">
                                {loan.loanNo}
                              </span>{" "}
                              · {loan.assetName} ({loan.assetCode})
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-700">
                              Jatuh tempo: {formatDateWib(loan.dateDue)}
                            </p>
                          </div>
                          <StatusBadge domain="loan" status={loan.status} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            )}

            <p className="text-xs text-slate-600">
              Catatan: Aset fasilitas dengan PIC Divisi dikelola oleh Lead
              departemen dan tidak masuk clearance resign perorangan.
            </p>
          </div>
        ) : null}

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

        <FormField id="ob-notes" label="Catatan Tambahan HR (Privat)">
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
            {isExit
              ? "Proses Offboarding & Cabut Sesi"
              : "Bekukan Akun & Cabut Sesi"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
