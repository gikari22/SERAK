"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Paperclip, Trash, UploadSimple } from "@phosphor-icons/react/ssr";
import type { TicketSlaHoursSetting } from "@/shared/constants/defaults";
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
import { formatFileSize } from "@/features/requests/mock-data";
import {
  MAX_TICKET_ATTACHMENT_BYTES,
  MOCK_TICKET_CATEGORIES,
  TICKET_PRIORITY_LABELS,
} from "@/features/tickets/mock-data";
import type {
  TicketDepartmentOption,
  TicketPriority,
} from "@/features/tickets/types";

const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".pdf"];

export interface CreateTicketModalProps {
  open: boolean;
  onClose: () => void;
  departments: TicketDepartmentOption[];
  slaHours: TicketSlaHoursSetting;
  onCreateTicket: (payload: {
    targetDepartmentId: string;
    category: string;
    priority: TicketPriority;
    title: string;
    description: string;
    erpRefNumber: string | null;
    attachmentFileName: string | null;
    attachmentSizeBytes: number | null;
  }) => void | Promise<void>;
}

export function CreateTicketModal({
  open,
  onClose,
  departments,
  slaHours,
  onCreateTicket,
}: CreateTicketModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [targetDepartmentId, setTargetDepartmentId] = useState(
    departments[0]?.id ?? "",
  );
  const [category, setCategory] = useState(MOCK_TICKET_CATEGORIES[0] ?? "");
  const [priority, setPriority] = useState<TicketPriority>("medium");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [erpRefNumber, setErpRefNumber] = useState("");
  const [photo, setPhoto] = useState<{ name: string; size: number } | null>(
    null,
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  useEffect(() => {
    if (!targetDepartmentId && departments[0]?.id) {
      setTargetDepartmentId(departments[0].id);
    }
  }, [departments, targetDepartmentId]);

  function handleFileChange(file: File | undefined) {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setFieldErrors((prev) => ({
        ...prev,
        photo: "Format bukti harus JPG, PNG, WEBP, atau PDF.",
      }));
      setPhoto(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > MAX_TICKET_ATTACHMENT_BYTES) {
      setFieldErrors((prev) => ({
        ...prev,
        photo: `Ukuran file ${formatFileSize(file.size)} melebihi batas 5 MB.`,
      }));
      setPhoto(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.photo;
      return next;
    });
    setPhoto({ name: file.name, size: file.size });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: ErrorSummaryItem[] = [];

    if (!targetDepartmentId) {
      const msg = "Pilih divisi tujuan terlebih dahulu.";
      nextFieldErrors.targetDepartmentId = msg;
      nextSummary.push({ fieldId: "tkt-dept", message: msg });
    }
    if (title.trim().length < 5) {
      const msg = "Judul tiket wajib diisi minimal 5 karakter.";
      nextFieldErrors.title = msg;
      nextSummary.push({ fieldId: "tkt-title", message: msg });
    }
    if (description.trim().length < 10) {
      const msg = "Deskripsi masalah wajib diisi minimal 10 karakter.";
      nextFieldErrors.description = msg;
      nextSummary.push({ fieldId: "tkt-description", message: msg });
    }
    if (fieldErrors.photo) {
      nextFieldErrors.photo = fieldErrors.photo;
      nextSummary.push({ fieldId: "tkt-photo", message: fieldErrors.photo });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);
    if (nextSummary.length > 0) {
      return;
    }

    onCreateTicket({
      targetDepartmentId,
      category,
      priority,
      title: title.trim(),
      description: description.trim(),
      erpRefNumber: erpRefNumber.trim()
        ? erpRefNumber.trim().toUpperCase()
        : null,
      attachmentFileName: photo?.name ?? null,
      attachmentSizeBytes: photo?.size ?? null,
    });
    setTitle("");
    setDescription("");
    setErpRefNumber("");
    setPhoto(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setFieldErrors({});
    setSummaryErrors([]);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Buat Tiket Baru"
      description="Nomor tiket otomatis (TKT/YYYY/XXXX) dengan target SLA sesuai prioritas."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="tkt-dept"
            label="Divisi Tujuan"
            required
            error={fieldErrors.targetDepartmentId}
          >
            <Select
              id="tkt-dept"
              value={targetDepartmentId}
              onChange={(e) => setTargetDepartmentId(e.target.value)}
            >
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name} ({dept.code})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField id="tkt-category" label="Kategori Masalah" required>
            <Select
              id="tkt-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {MOCK_TICKET_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="tkt-priority"
            label="Prioritas & Target SLA"
            required
          >
            <Select
              id="tkt-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TicketPriority)}
            >
              {(Object.keys(TICKET_PRIORITY_LABELS) as TicketPriority[]).map(
                (p) => (
                  <option key={p} value={p}>
                    {TICKET_PRIORITY_LABELS[p]} (SLA {slaHours[p]} jam)
                  </option>
                ),
              )}
            </Select>
          </FormField>

          <FormField
            id="tkt-erp-ref"
            label="Ref. Dokumen ERP (opsional)"
            hint="Contoh: PO/ERP/2026/0841 atau PR/GA/2026/0312"
          >
            <Input
              id="tkt-erp-ref"
              value={erpRefNumber}
              onChange={(e) => setErpRefNumber(e.target.value)}
              placeholder="PO/ERP/2026/XXXX"
              className="font-mono uppercase"
            />
          </FormField>
        </div>

        <FormField
          id="tkt-title"
          label="Judul Masalah"
          required
          error={fieldErrors.title}
        >
          <Input
            id="tkt-title"
            value={title}
            hasError={Boolean(fieldErrors.title)}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Scanner barcode lantai 2 tidak bisa connect Wi-Fi"
            required
          />
        </FormField>

        <FormField
          id="tkt-description"
          label="Deskripsi Detail"
          hint="Sertakan lokasi, waktu kejadian, dan dampak operasional."
          required
          error={fieldErrors.description}
        >
          <Textarea
            id="tkt-description"
            value={description}
            hasError={Boolean(fieldErrors.description)}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan kronologi kendala secara singkat dan jelas..."
            rows={3}
            required
          />
        </FormField>

        <FormField
          id="tkt-photo"
          label="Upload Foto Bukti (opsional — aktif di v1.1)"
          hint="Format JPG, PNG, WEBP, atau PDF — maksimal 5 MB."
          error={fieldErrors.photo}
        >
          <input
            ref={fileInputRef}
            id="tkt-photo"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.pdf"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
            className="sr-only"
          />
          {photo ? (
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
                    {photo.name}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-slate-600">
                    {formatFileSize(photo.size)}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                type="button"
                onClick={() => {
                  setPhoto(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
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
              <span>Pilih Foto Bukti (Maks. 5 MB)</span>
            </button>
          )}
        </FormField>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit">Kirim Tiket</Button>
        </div>
      </form>
    </Modal>
  );
}