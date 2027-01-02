"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  EnvelopeSimple,
  Plus,
  Prohibit,
  UserCircle,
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
  type ErrorSummaryItem,
} from "@/shared/ui";
import type { ApproverOption } from "@/features/employees/types";
import type { SoftwareSubscriptionRecord } from "@/features/subscriptions/types";

export interface ManageSeatsModalProps {
  open: boolean;
  onClose: () => void;
  subscription: SoftwareSubscriptionRecord | null;
  employees: readonly ApproverOption[];
  isBusy?: boolean;
  onAssignSeat: (payload: {
    subscriptionId: string;
    employeeId: string;
    accountEmail: string | null;
    notes: string | null;
  }) => void | Promise<void>;
  onRevokeSeat: (payload: {
    subscriptionId: string;
    seatId: string;
    notes: string | null;
  }) => void | Promise<void>;
}

export function ManageSeatsModal({
  open,
  onClose,
  subscription,
  employees,
  isBusy = false,
  onAssignSeat,
  onRevokeSeat,
}: ManageSeatsModalProps) {
  const [employeeId, setEmployeeId] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setEmployeeId("");
    setAccountEmail("");
    setNotes("");
    setFieldErrors({});
    setSummaryErrors([]);
  }, [open, subscription?.id]);

  const activeSeats = useMemo(
    () => (subscription?.seats ?? []).filter((s) => s.status === "active"),
    [subscription],
  );
  const revokedSeats = useMemo(
    () => (subscription?.seats ?? []).filter((s) => s.status === "revoked"),
    [subscription],
  );
  const activeEmployeeIds = useMemo(
    () => new Set(activeSeats.map((s) => s.employeeId)),
    [activeSeats],
  );

  const availableEmployees = useMemo(
    () => employees.filter((e) => !activeEmployeeIds.has(e.id)),
    [employees, activeEmployeeIds],
  );

  if (!subscription) {
    return null;
  }

  const isFull = activeSeats.length >= subscription.totalSeats;
  const isInactiveSub = subscription.status !== "active";

  async function handleAssign(event: FormEvent) {
    event.preventDefault();
    if (!subscription) return;

    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: ErrorSummaryItem[] = [];

    if (!employeeId) {
      const msg = "Pilih karyawan penerima seat terlebih dahulu.";
      nextFieldErrors.employeeId = msg;
      nextSummary.push({ fieldId: "seat-emp", message: msg });
    }
    const trimmedEmail = accountEmail.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      const msg = "Format email akun SaaS tidak valid.";
      nextFieldErrors.accountEmail = msg;
      nextSummary.push({ fieldId: "seat-email", message: msg });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);
    if (nextSummary.length > 0) return;

    await onAssignSeat({
      subscriptionId: subscription.id,
      employeeId,
      accountEmail: trimmedEmail || null,
      notes: notes.trim() || null,
    });
    setEmployeeId("");
    setAccountEmail("");
    setNotes("");
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Kelola Seat — ${subscription.name}`}
      description={`${subscription.vendor} · Kuota terpakai ${activeSeats.length}/${subscription.totalSeats} seat`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        {/* Form Assign Seat Baru */}
        <form
          onSubmit={handleAssign}
          noValidate
          className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="label-micro text-slate-700">
              Berikan Seat Baru ke Karyawan
            </h3>
            <span
              className={[
                "rounded border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums",
                isFull
                  ? "border-red-300 bg-red-50 text-red-800"
                  : "border-emerald-300 bg-emerald-50 text-emerald-900",
              ].join(" ")}
            >
              {activeSeats.length}/{subscription.totalSeats} terpakai
            </span>
          </div>

          <ErrorSummary errors={summaryErrors} />

          {isInactiveSub || isFull ? (
            <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-950">
              <Warning
                size={16}
                weight="regular"
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-amber-700"
              />
              <span>
                {isInactiveSub
                  ? "Langganan sedang tidak aktif. Aktifkan kembali langganan sebelum menambah seat baru."
                  : `Kapasitas seat sudah penuh (${activeSeats.length}/${subscription.totalSeats}). Cabut seat lama atau tambah total kuota seat di form edit.`}
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField
                  id="seat-emp"
                  label="Karyawan Aktif"
                  required
                  error={fieldErrors.employeeId}
                >
                  <Select
                    id="seat-emp"
                    value={employeeId}
                    hasError={Boolean(fieldErrors.employeeId)}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    required
                  >
                    <option value="">-- Pilih karyawan --</option>
                    {availableEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({emp.nik}) — {emp.departmentName}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField
                  id="seat-email"
                  label="Email Akun SaaS (Opsional)"
                  error={fieldErrors.accountEmail}
                >
                  <Input
                    id="seat-email"
                    type="email"
                    value={accountEmail}
                    hasError={Boolean(fieldErrors.accountEmail)}
                    onChange={(e) => setAccountEmail(e.target.value)}
                    placeholder="nama@serak.local"
                  />
                </FormField>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <FormField id="seat-notes" label="Catatan Akses (Opsional)">
                    <Input
                      id="seat-notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Contoh: Editor Figma, Org Admin..."
                    />
                  </FormField>
                </div>
                <Button
                  type="submit"
                  isLoading={isBusy}
                  loadingText="Menambahkan..."
                >
                  <Plus size={16} weight="regular" aria-hidden="true" />
                  <span>Assign Seat</span>
                </Button>
              </div>
            </>
          )}
        </form>

        {/* Daftar Seat Aktif */}
        <section className="space-y-2.5">
          <h3 className="label-micro text-slate-700">
            Seat Aktif ({activeSeats.length})
          </h3>
          {activeSeats.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-xs text-slate-600">
              Belum ada karyawan yang memegang seat aktif pada langganan ini.
            </p>
          ) : (
            <ul className="space-y-2">
              {activeSeats.map((seat) => (
                <li
                  key={seat.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-[3px] border-slate-200 border-l-teal-700 bg-white p-3 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <UserCircle
                        size={16}
                        weight="regular"
                        aria-hidden="true"
                        className="shrink-0 text-teal-700"
                      />
                      <span className="truncate">{seat.employeeName}</span>
                      <span className="font-mono text-xs font-normal text-slate-500">
                        ({seat.employeeNik} · {seat.employeeDepartmentCode})
                      </span>
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <EnvelopeSimple
                          size={13}
                          weight="regular"
                          aria-hidden="true"
                        />
                        {seat.accountEmail ?? "Email belum dicatat"}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        Sejak {formatDateWib(seat.assignedAt.slice(0, 10))}
                      </span>
                    </p>
                    {seat.notes ? (
                      <p className="mt-1 text-xs text-slate-600">
                        {seat.notes}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={isBusy}
                    onClick={() =>
                      onRevokeSeat({
                        subscriptionId: subscription.id,
                        seatId: seat.id,
                        notes: "Dicabut melalui kelola seat SaaS",
                      })
                    }
                  >
                    <Prohibit size={15} weight="regular" aria-hidden="true" />
                    <span>Cabut Seat</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Riwayat Seat Dicabut */}
        {revokedSeats.length > 0 ? (
          <section className="space-y-2 border-t border-slate-200 pt-4">
            <h3 className="label-micro text-slate-500">
              Riwayat Seat Dicabut ({revokedSeats.length})
            </h3>
            <ul className="space-y-1.5">
              {revokedSeats.map((seat) => (
                <li
                  key={seat.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600"
                >
                  <div>
                    <span className="font-semibold text-slate-800">
                      {seat.employeeName}
                    </span>{" "}
                    <span className="font-mono">({seat.employeeNik})</span>
                    {seat.accountEmail ? ` · ${seat.accountEmail}` : ""}
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    Dicabut{" "}
                    {seat.revokedAt
                      ? formatDateWib(seat.revokedAt.slice(0, 10))
                      : "-"}
                    {seat.revokedByName ? ` oleh ${seat.revokedByName}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="flex justify-end border-t border-slate-200 pt-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </Modal>
  );
}
