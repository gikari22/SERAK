"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  Paperclip,
  Trash,
  UploadSimple,
  Warning,
} from "@phosphor-icons/react/ssr";
import {
  Button,
  ErrorSummary,
  FormField,
  Input,
  Modal,
  Select,
  Textarea,
  type ErrorSummaryItem,
} from "@/shared/ui";
import {
  ATTENDANCE_ISSUE_LABELS,
  calculateInclusiveDays,
  calculateTimeDurationHours,
  formatFileSize,
  LEAVE_SUBTYPE_LABELS,
  MAX_ATTACHMENT_BYTES,
  MOCK_TEAM_LEAVE_CALENDAR,
  PERMIT_CATEGORY_LABELS,
  REQUEST_REFERENCE_DATE,
  REQUEST_TYPE_LABELS,
} from "@/features/requests/mock-data";
import type {
  AttendanceFixPayload,
  LeaveBalanceSummary,
  LeavePayload,
  OvertimePayload,
  PermitPayload,
  RequestPayload,
  RequestType,
} from "@/features/requests/types";

const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".pdf"];
const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

export interface CreateRequestModalProps {
  open: boolean;
  onClose: () => void;
  leaveBalance: LeaveBalanceSummary;
  onSubmitRequest: (data: {
    type: RequestType;
    payload: RequestPayload;
    attachmentFileName: string | null;
    attachmentSizeBytes: number | null;
  }) => void;
}

export function CreateRequestModal({
  open,
  onClose,
  leaveBalance,
  onSubmitRequest,
}: CreateRequestModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [type, setType] = useState<RequestType>("leave");

  // Leave fields
  const [leaveSubtype, setLeaveSubtype] =
    useState<LeavePayload["leaveSubtype"]>("tahunan");
  const [startDate, setStartDate] = useState("2026-12-29");
  const [endDate, setEndDate] = useState("2026-12-30");

  // Permit fields
  const [permitCategory, setPermitCategory] =
    useState<PermitPayload["permitCategory"]>("urusan_pribadi");
  const [permitDate, setPermitDate] = useState(REQUEST_REFERENCE_DATE);
  const [permitStart, setPermitStart] = useState("08:00");
  const [permitEnd, setPermitEnd] = useState("10:00");

  // Overtime fields
  const [otMode, setOtMode] = useState<OvertimePayload["mode"]>("rencana");
  const [otDate, setOtDate] = useState(REQUEST_REFERENCE_DATE);
  const [otStart, setOtStart] = useState("17:00");
  const [otEnd, setOtEnd] = useState("20:00");

  // Attendance fix fields
  const [issueCategory, setIssueCategory] =
    useState<AttendanceFixPayload["issueCategory"]>("lupa_tap_masuk");
  const [fixDate, setFixDate] = useState(REQUEST_REFERENCE_DATE);
  const [expectedIn, setExpectedIn] = useState("08:00");
  const [expectedOut, setExpectedOut] = useState("17:00");

  // Shared
  const [reason, setReason] = useState("");
  const [attachmentFile, setAttachmentFile] = useState<{
    name: string;
    size: number;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  const leaveDays = calculateInclusiveDays(startDate, endDate);
  const otHours = calculateTimeDurationHours(otStart, otEnd);

  const overlappingTeamLeaves = useMemo(() => {
    if (type !== "leave" || !startDate || !endDate || endDate < startDate) {
      return [];
    }
    return MOCK_TEAM_LEAVE_CALENDAR.filter(
      (entry) => entry.startDate <= endDate && entry.endDate >= startDate,
    );
  }, [type, startDate, endDate]);

  function handleFileChange(file: File | undefined) {
    if (!file) {
      return;
    }
    const lowerName = file.name.toLowerCase();
    const extAllowed = ALLOWED_EXTENSIONS.some((ext) =>
      lowerName.endsWith(ext),
    );
    const mimeAllowed =
      file.type === "" || ALLOWED_MIME_TYPES.includes(file.type);

    if (!extAllowed || !mimeAllowed) {
      setFieldErrors((prev) => ({
        ...prev,
        attachment: "Format lampiran harus JPG, PNG, WEBP, atau PDF.",
      }));
      setAttachmentFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setFieldErrors((prev) => ({
        ...prev,
        attachment: `Ukuran file ${formatFileSize(file.size)} melebihi batas maksimal 5 MB.`,
      }));
      setAttachmentFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.attachment;
      return next;
    });
    setAttachmentFile({ name: file.name, size: file.size });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: ErrorSummaryItem[] = [];

    if (type === "leave") {
      if (!startDate || !endDate || endDate < startDate) {
        const msg =
          "Tanggal selesai cuti harus sama atau setelah tanggal mulai.";
        nextFieldErrors.endDate = msg;
        nextSummary.push({ fieldId: "req-leave-end", message: msg });
      } else if (
        leaveSubtype === "tahunan" &&
        leaveDays > leaveBalance.remainingDays
      ) {
        const msg = `Durasi cuti (${leaveDays} hari) melebihi sisa kuota tahunan (${leaveBalance.remainingDays} hari).`;
        nextFieldErrors.endDate = msg;
        nextSummary.push({ fieldId: "req-leave-end", message: msg });
      }
    } else if (type === "permit") {
      if (!permitDate) {
        const msg = "Tanggal izin wajib diisi.";
        nextFieldErrors.permitDate = msg;
        nextSummary.push({ fieldId: "req-permit-date", message: msg });
      }
      if (permitEnd <= permitStart) {
        const msg = "Jam selesai izin harus setelah jam mulai.";
        nextFieldErrors.permitEnd = msg;
        nextSummary.push({ fieldId: "req-permit-end", message: msg });
      }
    } else if (type === "overtime") {
      if (!otDate) {
        const msg = "Tanggal lembur wajib diisi.";
        nextFieldErrors.otDate = msg;
        nextSummary.push({ fieldId: "req-ot-date", message: msg });
      }
      if (otHours <= 0) {
        const msg = "Jam selesai lembur harus lebih besar dari jam mulai.";
        nextFieldErrors.otEnd = msg;
        nextSummary.push({ fieldId: "req-ot-end", message: msg });
      }
    } else if (type === "attendance_fix") {
      if (!fixDate) {
        const msg = "Tanggal absen yang dikoreksi wajib diisi.";
        nextFieldErrors.fixDate = msg;
        nextSummary.push({ fieldId: "req-fix-date", message: msg });
      }
    }

    if (reason.trim().length < 5) {
      const msg =
        type === "overtime"
          ? "Deskripsi pekerjaan lembur minimal 5 karakter."
          : "Alasan pengajuan minimal 5 karakter.";
      nextFieldErrors.reason = msg;
      nextSummary.push({ fieldId: "req-reason", message: msg });
    }

    if (fieldErrors.attachment) {
      nextFieldErrors.attachment = fieldErrors.attachment;
      nextSummary.push({
        fieldId: "req-attachment",
        message: fieldErrors.attachment,
      });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);
    if (nextSummary.length > 0) {
      return;
    }

    let payload: RequestPayload;
    if (type === "leave") {
      payload = {
        kind: "leave",
        leaveSubtype,
        startDate,
        endDate,
        durationDays: leaveDays,
        reason: reason.trim(),
      };
    } else if (type === "permit") {
      payload = {
        kind: "permit",
        permitCategory,
        date: permitDate,
        startTime: permitStart,
        endTime: permitEnd,
        reason: reason.trim(),
      };
    } else if (type === "overtime") {
      payload = {
        kind: "overtime",
        mode: otMode,
        date: otDate,
        startTime: otStart,
        endTime: otEnd,
        durationHours: otHours,
        workDescription: reason.trim(),
      };
    } else {
      payload = {
        kind: "attendance_fix",
        issueCategory,
        date: fixDate,
        expectedClockIn: expectedIn,
        expectedClockOut: expectedOut,
        reason: reason.trim(),
      };
    }

    // TODO: connect to Server Action
    onSubmitRequest({
      type,
      payload,
      attachmentFileName: attachmentFile?.name ?? null,
      attachmentSizeBytes: attachmentFile?.size ?? null,
    });
    setReason("");
    setAttachmentFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    setFieldErrors({});
    setSummaryErrors([]);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Buat Pengajuan HR"
      description="Alur persetujuan 2 lapis: Atasan/Lead (Tahap 1) lalu HR Final (Tahap 2)."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} />

        {/* Type Selector */}
        <div className="space-y-1.5">
          <span className="block text-sm font-semibold text-slate-800">
            Jenis Pengajuan
          </span>
          <div
            role="radiogroup"
            aria-label="Jenis pengajuan HR"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {(Object.keys(REQUEST_TYPE_LABELS) as RequestType[]).map(
              (option) => {
                const selected = type === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setType(option);
                      setFieldErrors({});
                      setSummaryErrors([]);
                    }}
                    className={[
                      "min-h-11 cursor-pointer rounded-md border px-2.5 text-sm font-semibold transition-colors",
                      selected
                        ? "border-teal-700 bg-teal-700 text-white"
                        : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
                    ].join(" ")}
                  >
                    {REQUEST_TYPE_LABELS[option]}
                  </button>
                );
              },
            )}
          </div>
        </div>

        {/* Dynamic Fields */}
        {type === "leave" ? (
          <div className="space-y-4">
            <FormField id="req-leave-subtype" label="Kategori Cuti" required>
              <Select
                id="req-leave-subtype"
                value={leaveSubtype}
                onChange={(e) =>
                  setLeaveSubtype(
                    e.target.value as LeavePayload["leaveSubtype"],
                  )
                }
              >
                {Object.entries(LEAVE_SUBTYPE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </Select>
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="req-leave-start" label="Tanggal Mulai" required>
                <Input
                  id="req-leave-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </FormField>
              <FormField
                id="req-leave-end"
                label="Tanggal Selesai"
                required
                error={fieldErrors.endDate}
              >
                <Input
                  id="req-leave-end"
                  type="date"
                  min={startDate}
                  value={endDate}
                  hasError={Boolean(fieldErrors.endDate)}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
              <span>
                Durasi:{" "}
                <strong className="font-mono tabular-nums text-slate-900">
                  {leaveDays} hari
                </strong>
              </span>
              <span>
                Sisa kuota tahunan:{" "}
                <strong className="font-mono tabular-nums text-teal-700">
                  {leaveBalance.remainingDays} hari
                </strong>
              </span>
            </div>

            {overlappingTeamLeaves.length > 0 ? (
              <div className="flex items-start gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-xs text-amber-900">
                <Warning
                  size={16}
                  weight="regular"
                  aria-hidden="true"
                  className="mt-0.5 shrink-0"
                />
                <div>
                  <p className="font-semibold">
                    Ada {overlappingTeamLeaves.length} rekan satu divisi cuti di
                    tanggal ini:
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {overlappingTeamLeaves.map((entry) => (
                      <li key={entry.id}>
                        {entry.employeeName} (
                        <span className="font-mono tabular-nums">
                          {entry.startDate} – {entry.endDate}
                        </span>
                        )
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {type === "permit" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="req-permit-cat" label="Kategori Izin" required>
                <Select
                  id="req-permit-cat"
                  value={permitCategory}
                  onChange={(e) =>
                    setPermitCategory(
                      e.target.value as PermitPayload["permitCategory"],
                    )
                  }
                >
                  {Object.entries(PERMIT_CATEGORY_LABELS).map(
                    ([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ),
                  )}
                </Select>
              </FormField>

              <FormField
                id="req-permit-date"
                label="Tanggal Izin"
                required
                error={fieldErrors.permitDate}
              >
                <Input
                  id="req-permit-date"
                  type="date"
                  value={permitDate}
                  hasError={Boolean(fieldErrors.permitDate)}
                  onChange={(e) => setPermitDate(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="req-permit-start" label="Jam Mulai" required>
                <Input
                  id="req-permit-start"
                  type="time"
                  value={permitStart}
                  onChange={(e) => setPermitStart(e.target.value)}
                  required
                />
              </FormField>
              <FormField
                id="req-permit-end"
                label="Jam Selesai"
                required
                error={fieldErrors.permitEnd}
              >
                <Input
                  id="req-permit-end"
                  type="time"
                  value={permitEnd}
                  hasError={Boolean(fieldErrors.permitEnd)}
                  onChange={(e) => setPermitEnd(e.target.value)}
                  required
                />
              </FormField>
            </div>
          </div>
        ) : null}

        {type === "overtime" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="req-ot-mode" label="Mode SPL" required>
                <Select
                  id="req-ot-mode"
                  value={otMode}
                  onChange={(e) =>
                    setOtMode(e.target.value as OvertimePayload["mode"])
                  }
                >
                  <option value="rencana">Rencana (Sebelum Lembur)</option>
                  <option value="aktual">Aktual (Setelah Pelaksanaan)</option>
                </Select>
              </FormField>

              <FormField
                id="req-ot-date"
                label="Tanggal Lembur"
                required
                error={fieldErrors.otDate}
              >
                <Input
                  id="req-ot-date"
                  type="date"
                  value={otDate}
                  hasError={Boolean(fieldErrors.otDate)}
                  onChange={(e) => setOtDate(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="req-ot-start" label="Jam Mulai" required>
                <Input
                  id="req-ot-start"
                  type="time"
                  value={otStart}
                  onChange={(e) => setOtStart(e.target.value)}
                  required
                />
              </FormField>
              <FormField
                id="req-ot-end"
                label="Jam Selesai"
                required
                error={fieldErrors.otEnd}
              >
                <Input
                  id="req-ot-end"
                  type="time"
                  value={otEnd}
                  hasError={Boolean(fieldErrors.otEnd)}
                  onChange={(e) => setOtEnd(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
              Estimasi durasi lembur otomatis:{" "}
              <strong className="font-mono tabular-nums text-teal-700">
                {otHours} jam
              </strong>
            </div>
          </div>
        ) : null}

        {type === "attendance_fix" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                id="req-fix-category"
                label="Kendala Absen"
                required
              >
                <Select
                  id="req-fix-category"
                  value={issueCategory}
                  onChange={(e) =>
                    setIssueCategory(
                      e.target.value as AttendanceFixPayload["issueCategory"],
                    )
                  }
                >
                  {Object.entries(ATTENDANCE_ISSUE_LABELS).map(
                    ([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ),
                  )}
                </Select>
              </FormField>

              <FormField
                id="req-fix-date"
                label="Tanggal Absen"
                required
                error={fieldErrors.fixDate}
              >
                <Input
                  id="req-fix-date"
                  type="date"
                  value={fixDate}
                  hasError={Boolean(fieldErrors.fixDate)}
                  onChange={(e) => setFixDate(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                id="req-fix-in"
                label="Jam Masuk Seharusnya"
                required
              >
                <Input
                  id="req-fix-in"
                  type="time"
                  value={expectedIn}
                  onChange={(e) => setExpectedIn(e.target.value)}
                  required
                />
              </FormField>
              <FormField
                id="req-fix-out"
                label="Jam Pulang Seharusnya"
                required
              >
                <Input
                  id="req-fix-out"
                  type="time"
                  value={expectedOut}
                  onChange={(e) => setExpectedOut(e.target.value)}
                  required
                />
              </FormField>
            </div>
          </div>
        ) : null}

        {/* Alasan / Deskripsi */}
        <FormField
          id="req-reason"
          label={
            type === "overtime"
              ? "Deskripsi Pekerjaan Lembur"
              : "Alasan Pengajuan"
          }
          required
          error={fieldErrors.reason}
        >
          <Textarea
            id="req-reason"
            value={reason}
            hasError={Boolean(fieldErrors.reason)}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              type === "overtime"
                ? "Uraikan target atau pekerjaan yang diselesaikan selama lembur..."
                : "Tuliskan alasan singkat dan jelas..."
            }
            rows={3}
            required
          />
        </FormField>

        {/* Lampiran (Maks 5 MB) */}
        <FormField
          id="req-attachment"
          label="Lampiran Pendukung (opsional)"
          hint="Format JPG, PNG, WEBP, atau PDF — maksimal 5 MB (disimpan privat di Cloudflare R2)."
          error={fieldErrors.attachment}
        >
          <input
            ref={fileInputRef}
            id="req-attachment"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.pdf"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
            className="sr-only"
          />
          {attachmentFile ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-teal-300 bg-teal-50 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <Paperclip
                  size={18}
                  weight="regular"
                  aria-hidden="true"
                  className="shrink-0 text-teal-700"
                />
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-semibold text-slate-900">
                    {attachmentFile.name}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-slate-600">
                    {formatFileSize(attachmentFile.size)}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                type="button"
                onClick={() => {
                  setAttachmentFile(null);
                  if (fileInputRef.current) {
                    fileInputRef.current.value = "";
                  }
                }}
              >
                <Trash size={16} weight="regular" aria-hidden="true" />
                <span>Hapus</span>
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-slate-400 bg-slate-50 px-4 text-sm font-semibold text-slate-800 transition-colors hover:border-teal-700 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <UploadSimple size={18} weight="regular" aria-hidden="true" />
              <span>Pilih File Lampiran (Maks. 5 MB)</span>
            </button>
          )}
        </FormField>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit">Kirim Pengajuan</Button>
        </div>
      </form>
    </Modal>
  );
}
