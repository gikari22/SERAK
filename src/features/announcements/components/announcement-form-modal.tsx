"use client";

import { useEffect, useState, type FormEvent } from "react";
import { FloppyDisk } from "@phosphor-icons/react/ssr";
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
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_CATEGORY_LABELS,
  isValidExternalDocumentUrl,
} from "@/features/announcements/helpers";
import type {
  AnnouncementCategory,
  AnnouncementDepartmentOption,
  AnnouncementItem,
} from "@/features/announcements/types";

export interface AnnouncementFormPayload {
  id?: string;
  category: AnnouncementCategory;
  title: string;
  content: string;
  documentUrl: string | null;
  targetDepartmentId: string | null;
  isPinned: boolean;
  requiresAcknowledgment: boolean;
  expiresAt: string | null;
}

export interface AnnouncementFormModalProps {
  open: boolean;
  onClose: () => void;
  editingItem: AnnouncementItem | null;
  departments: readonly AnnouncementDepartmentOption[];
  isSubmitting: boolean;
  onSubmit: (payload: AnnouncementFormPayload) => Promise<boolean>;
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function AnnouncementFormModal({
  open,
  onClose,
  editingItem,
  departments,
  isSubmitting,
  onSubmit,
}: AnnouncementFormModalProps) {
  const [category, setCategory] = useState<AnnouncementCategory>("pengumuman");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [documentUrl, setDocumentUrl] = useState("");
  const [targetDepartmentId, setTargetDepartmentId] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [requiresAcknowledgment, setRequiresAcknowledgment] = useState(false);
  const [expiresAt, setExpiresAt] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setCategory(editingItem.category);
      setTitle(editingItem.title);
      setContent(editingItem.content);
      setDocumentUrl(editingItem.documentUrl ?? "");
      setTargetDepartmentId(editingItem.targetDepartmentId ?? "");
      setIsPinned(editingItem.isPinned);
      setRequiresAcknowledgment(editingItem.requiresAcknowledgment);
      setExpiresAt(toDateInputValue(editingItem.expiresAt));
    } else {
      setCategory("pengumuman");
      setTitle("");
      setContent("");
      setDocumentUrl("");
      setTargetDepartmentId("");
      setIsPinned(false);
      setRequiresAcknowledgment(false);
      setExpiresAt("");
    }
    setFieldErrors({});
    setSummaryErrors([]);
  }, [open, editingItem]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: ErrorSummaryItem[] = [];

    if (title.trim().length < 3) {
      const msg = "Judul minimal 3 karakter.";
      nextFieldErrors.title = msg;
      nextSummary.push({ fieldId: "ann-title", message: msg });
    }
    if (content.trim().length < 10) {
      const msg = "Isi pengumuman, memo, atau SOP minimal 10 karakter.";
      nextFieldErrors.content = msg;
      nextSummary.push({ fieldId: "ann-content", message: msg });
    }
    if (documentUrl.trim() && !isValidExternalDocumentUrl(documentUrl)) {
      const msg =
        "URL dokumen eksternal harus diawali https:// atau http:// yang valid.";
      nextFieldErrors.documentUrl = msg;
      nextSummary.push({ fieldId: "ann-doc-url", message: msg });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);
    if (nextSummary.length > 0) {
      return;
    }

    const ok = await onSubmit({
      ...(editingItem ? { id: editingItem.id } : {}),
      category,
      title: title.trim(),
      content: content.trim(),
      documentUrl: documentUrl.trim() ? documentUrl.trim() : null,
      targetDepartmentId: targetDepartmentId || null,
      isPinned,
      requiresAcknowledgment,
      expiresAt: expiresAt || null,
    });

    if (ok) {
      onClose();
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editingItem
          ? "Edit Pengumuman, Memo atau SOP"
          : "Buat Pengumuman, Memo atau SOP"
      }
      description="Informasi yang dipublikasikan akan tampil sesuai target audiens dan mencatat bukti baca karyawan."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="ann-category" label="Kategori" required>
            <Select
              id="ann-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as AnnouncementCategory)
              }
              required
            >
              {ANNOUNCEMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {ANNOUNCEMENT_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="ann-target-dept"
            label="Target Audiens"
            hint="Kosongkan untuk seluruh perusahaan."
          >
            <Select
              id="ann-target-dept"
              value={targetDepartmentId}
              onChange={(e) => setTargetDepartmentId(e.target.value)}
            >
              <option value="">Seluruh Perusahaan</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name} ({dept.code})
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <FormField
          id="ann-title"
          label="Judul"
          required
          error={fieldErrors.title}
        >
          <Input
            id="ann-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Jadwal Cutoff Payroll & Tutup Buku Bulanan"
            maxLength={160}
            hasError={Boolean(fieldErrors.title)}
            required
          />
        </FormField>

        <FormField
          id="ann-content"
          label="Isi Pengumuman / Ringkasan SOP"
          hint="Mendukung teks multi-baris atau poin bernomor."
          required
          error={fieldErrors.content}
        >
          <Textarea
            id="ann-content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Tuliskan isi pengumuman, memo internal, atau prosedur SOP dengan bahasa operasional yang jelas..."
            rows={6}
            hasError={Boolean(fieldErrors.content)}
            required
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="ann-doc-url"
            label="Tautan Dokumen Eksternal (Opsional)"
            hint="Hanya tautan https:// atau http:// (PDF/Drive/Intranet)."
            error={fieldErrors.documentUrl}
          >
            <Input
              id="ann-doc-url"
              type="url"
              value={documentUrl}
              onChange={(e) => setDocumentUrl(e.target.value)}
              placeholder="https://docs.perusahaan.id/sop/..."
              hasError={Boolean(fieldErrors.documentUrl)}
            />
          </FormField>

          <FormField
            id="ann-expires"
            label="Tanggal Kedaluwarsa (Opsional)"
            hint="Otomatis disembunyikan dari karyawan setelah tanggal ini."
          >
            <Input
              id="ann-expires"
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="h-4 w-4 accent-teal-700"
            />
            <span>Sematkan di urutan teratas (Pinned)</span>
          </label>

          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={requiresAcknowledgment}
              onChange={(e) => setRequiresAcknowledgment(e.target.checked)}
              className="h-4 w-4 accent-teal-700"
            />
            <span>Wajib Konfirmasi Baca (Read Receipt)</span>
          </label>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Batal
          </Button>
          <Button
            type="submit"
            isLoading={isSubmitting}
            loadingText="Menyimpan..."
          >
            <FloppyDisk size={18} weight="regular" aria-hidden="true" />
            <span>{editingItem ? "Simpan Perubahan" : "Publikasikan"}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
