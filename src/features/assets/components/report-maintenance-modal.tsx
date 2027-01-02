"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Ticket, Warning, Wrench } from "@phosphor-icons/react/ssr";
import {
  Button,
  ErrorSummary,
  FormField,
  Modal,
  Textarea,
  type ErrorSummaryItem,
} from "@/shared/ui";
import type {
  AssetCatalogItem,
  AssetCategoryRecord,
} from "@/features/assets/types";
import type { DepartmentOption } from "@/features/employees/types";

export interface ReportMaintenanceModalProps {
  open: boolean;
  onClose: () => void;
  asset: AssetCatalogItem | null;
  category: AssetCategoryRecord | null;
  departments: readonly DepartmentOption[];
  isSubmitting?: boolean;
  onSubmitReport: (payload: {
    assetId: string;
    issueDescription: string;
  }) => void | Promise<void>;
}

export function ReportMaintenanceModal({
  open,
  onClose,
  asset,
  category,
  departments,
  isSubmitting = false,
  onSubmitReport,
}: ReportMaintenanceModalProps) {
  const [issueDescription, setIssueDescription] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setIssueDescription("");
    setFieldError("");
    setSummaryErrors([]);
  }, [open, asset]);

  if (!asset) {
    return null;
  }

  const effectiveDeptId =
    asset.maintenanceDepartmentId ?? category?.maintenanceDepartmentId ?? null;
  const resolvedDept = effectiveDeptId
    ? departments.find((d) => d.id === effectiveDeptId)
    : null;
  const effectiveDeptLabel =
    resolvedDept
      ? `${resolvedDept.code} — ${resolvedDept.name}`
      : asset.maintenanceDepartmentName
        ? `${asset.maintenanceDepartmentCode ?? ""} — ${asset.maintenanceDepartmentName}`.trim()
        : category?.maintenanceDepartmentName
          ? `${category.maintenanceDepartmentCode ?? ""} — ${category.maintenanceDepartmentName}`.trim()
          : null;
  const routingSource = asset.maintenanceDepartmentId
    ? "Override unit aset"
    : category?.maintenanceDepartmentId
      ? `Default kategori (${asset.categoryName})`
      : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!asset) return;

    const trimmed = issueDescription.trim();
    if (trimmed.length < 5) {
      const msg = "Jelaskan kronologi kerusakan minimal 5 karakter.";
      setFieldError(msg);
      setSummaryErrors([{ fieldId: "maint-issue-desc", message: msg }]);
      return;
    }

    setFieldError("");
    setSummaryErrors([]);
    await onSubmitReport({
      assetId: asset.id,
      issueDescription: trimmed,
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Laporkan Kerusakan / Maintenance"
      description="Menandai aset bermasalah dan menerbitkan tiket perbaikan otomatis ke divisi maintenance."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} />

        {/* Ringkasan aset */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold tabular-nums text-teal-800">
              {asset.code}
            </span>
            <span className="text-xs text-slate-600">{asset.categoryName}</span>
          </div>
          <p className="mt-1 font-semibold text-slate-900">{asset.name}</p>
          <p className="mt-0.5 text-xs text-slate-600">
            Lokasi: {asset.location ?? "Belum dicatat"}
          </p>
        </div>

        {/* Info routing auto-tiket */}
        {effectiveDeptLabel ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-l-[3px] border-teal-300 border-l-teal-700 bg-teal-50 p-3 text-xs text-teal-950">
            <Ticket
              size={18}
              weight="regular"
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-teal-700"
            />
            <div>
              <p className="font-semibold">
                Auto-Tiket Prioritas Tinggi → {effectiveDeptLabel}
              </p>
              <p className="mt-0.5 text-teal-900/80">
                Sumber routing: {routingSource}. Jika sudah ada tiket aktif
                untuk aset ini, sistem otomatis memakai tiket existing (anti
                duplikat).
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-lg border border-l-[3px] border-amber-300 border-l-amber-600 bg-amber-50 p-3 text-xs text-amber-950">
            <Warning
              size={18}
              weight="regular"
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-amber-700"
            />
            <div>
              <p className="font-semibold">
                Divisi Maintenance Belum Dikonfigurasi
              </p>
              <p className="mt-0.5 text-amber-900/90">
                Status aset tetap akan diperbarui menjadi rusak, tetapi tiket
                otomatis tidak akan dibuat sampai Divisi Maintenance diatur pada
                aset atau kategorinya.
              </p>
            </div>
          </div>
        )}

        <FormField
          id="maint-issue-desc"
          label="Kronologi & Gejala Kerusakan"
          hint="Jelaskan kendala fisik/teknis yang terjadi agar tim perbaikan dapat membawa suku cadang yang tepat."
          required
          error={fieldError}
        >
          <Textarea
            id="maint-issue-desc"
            value={issueDescription}
            hasError={Boolean(fieldError)}
            onChange={(e) => setIssueDescription(e.target.value)}
            placeholder="Contoh: Layar berkedip saat menyala, port USB-C longgar dan tidak bisa mengisi daya."
            rows={4}
            required
          />
        </FormField>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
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
            variant="danger"
            isLoading={isSubmitting}
            loadingText="Mengirim Laporan..."
          >
            <Wrench size={16} weight="regular" aria-hidden="true" />
            <span>Kirim Laporan Rusak</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
