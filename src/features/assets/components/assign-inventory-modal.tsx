"use client";

import { useEffect, useState, type FormEvent } from "react";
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
import type {
  ApproverOption,
  DepartmentOption,
} from "@/features/employees/types";
import type {
  AssetCatalogItem,
  InventoryPicType,
} from "@/features/assets/types";

export interface AssignInventoryModalProps {
  open: boolean;
  onClose: () => void;
  asset: AssetCatalogItem | null;
  employees: readonly ApproverOption[];
  departments: readonly DepartmentOption[];
  onSubmitAssign: (payload: {
    assetId: string;
    picType: InventoryPicType;
    assignedEmployeeId: string | null;
    ownerDepartmentId: string | null;
    location: string | null;
    note: string | null;
  }) => Promise<void> | void;
}

export function AssignInventoryModal({
  open,
  onClose,
  asset,
  employees,
  departments,
  onSubmitAssign,
}: AssignInventoryModalProps) {
  const [picType, setPicType] = useState<InventoryPicType>("unassigned");
  const [assignedEmployeeId, setAssignedEmployeeId] = useState("");
  const [ownerDepartmentId, setOwnerDepartmentId] = useState("");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  useEffect(() => {
    if (!open || !asset) {
      return;
    }
    if (asset.assignedEmployeeId) {
      setPicType("employee");
      setAssignedEmployeeId(asset.assignedEmployeeId);
      setOwnerDepartmentId("");
    } else if (asset.ownerDepartmentId) {
      setPicType("department");
      setOwnerDepartmentId(asset.ownerDepartmentId);
      setAssignedEmployeeId("");
    } else {
      setPicType("unassigned");
      setAssignedEmployeeId("");
      setOwnerDepartmentId("");
    }
    setLocation(asset.location ?? "");
    setNote("");
    setFieldErrors({});
    setSummaryErrors([]);
  }, [open, asset]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!asset) return;

    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: ErrorSummaryItem[] = [];

    if (picType === "employee" && !assignedEmployeeId) {
      const msg = "Pilih karyawan PIC terlebih dahulu.";
      nextFieldErrors.assignedEmployeeId = msg;
      nextSummary.push({ fieldId: "assign-pic-employee", message: msg });
    }

    if (picType === "department" && !ownerDepartmentId) {
      const msg = "Pilih divisi PIC terlebih dahulu.";
      nextFieldErrors.ownerDepartmentId = msg;
      nextSummary.push({ fieldId: "assign-pic-department", message: msg });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);
    if (nextSummary.length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitAssign({
        assetId: asset.id,
        picType,
        assignedEmployeeId:
          picType === "employee" ? assignedEmployeeId || null : null,
        ownerDepartmentId:
          picType === "department" ? ownerDepartmentId || null : null,
        location: location.trim() || null,
        note: note.trim() || null,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        asset
          ? `Serah Terima / Ubah PIC (${asset.code})`
          : "Serah Terima Inventaris"
      }
      description="Ubah penanggung jawab (PIC Karyawan / PIC Divisi), perbarui lokasi fisik, atau tarik aset kembali ke gudang."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} />

        {asset ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
            <p className="font-semibold text-slate-900">{asset.name}</p>
            <p className="mt-0.5 font-mono text-xs text-slate-600">
              {asset.code} · {asset.categoryName}
            </p>
          </div>
        ) : null}

        <FormField
          id="assign-pic-type"
          label="Tipe Penanggung Jawab (PIC)"
          hint="PIC Karyawan masuk Clearance Resign. PIC Divisi otomatis dipegang Lead aktif divisi terkait."
          required
        >
          <Select
            id="assign-pic-type"
            value={picType}
            onChange={(e) => setPicType(e.target.value as InventoryPicType)}
          >
            <option value="employee">PIC Karyawan (Inventaris Perorangan)</option>
            <option value="department">
              PIC Divisi (Fasilitas Umum / Lead Departemen)
            </option>
            <option value="unassigned">
              Tarik ke Gudang / Belum Ditugaskan
            </option>
          </Select>
        </FormField>

        {picType === "employee" ? (
          <FormField
            id="assign-pic-employee"
            label="Karyawan PIC"
            required
            error={fieldErrors.assignedEmployeeId}
          >
            <Select
              id="assign-pic-employee"
              value={assignedEmployeeId}
              hasError={Boolean(fieldErrors.assignedEmployeeId)}
              onChange={(e) => setAssignedEmployeeId(e.target.value)}
              required
            >
              <option value="">-- Pilih karyawan aktif --</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.nik}) — {emp.departmentName}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}

        {picType === "department" ? (
          <FormField
            id="assign-pic-department"
            label="Divisi PIC"
            hint="Penanggung jawab otomatis adalah Lead aktif departemen ini dan tidak masuk clearance resign perorangan."
            required
            error={fieldErrors.ownerDepartmentId}
          >
            <Select
              id="assign-pic-department"
              value={ownerDepartmentId}
              hasError={Boolean(fieldErrors.ownerDepartmentId)}
              onChange={(e) => setOwnerDepartmentId(e.target.value)}
              required
            >
              <option value="">-- Pilih divisi --</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.code} — {dept.name}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}

        <FormField
          id="assign-location"
          label="Lokasi Fisik"
          hint="Contoh: Meja Kerja WH-04, Area Timbang Gudang B, Pantry Lantai 2"
        >
          <Input
            id="assign-location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Masukkan lokasi penempatan aset..."
          />
        </FormField>

        <FormField
          id="assign-note"
          label="Catatan Serah Terima (Opsional)"
          hint="Dicatat otomatis di log audit & riwayat chatter aset."
        >
          <Textarea
            id="assign-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Contoh: Serah terima unit baru lengkap dengan charger & tas."
            rows={2}
          />
        </FormField>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            isLoading={submitting}
            loadingText="Menyimpan..."
          >
            {picType === "unassigned"
              ? "Tarik ke Gudang"
              : "Simpan Serah Terima"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
