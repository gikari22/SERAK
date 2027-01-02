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
  AssetAllocationMode,
  AssetCatalogItem,
  AssetCategoryRecord,
  AssetStatus,
  InventoryPicType,
} from "@/features/assets/types";

export interface AssetFormModalProps {
  open: boolean;
  onClose: () => void;
  categories: readonly AssetCategoryRecord[];
  employees: readonly ApproverOption[];
  departments: readonly DepartmentOption[];
  editing: AssetCatalogItem | null;
  onSaveAsset: (payload: {
    id?: string;
    code: string;
    name: string;
    categoryId: string;
    allocationMode: AssetAllocationMode;
    assignedEmployeeId: string | null;
    ownerDepartmentId: string | null;
    maintenanceDepartmentId: string | null;
    location: string | null;
    status: AssetStatus;
    conditionNote: string;
  }) => void;
}

export function AssetFormModal({
  open,
  onClose,
  categories,
  employees,
  departments,
  editing,
  onSaveAsset,
}: AssetFormModalProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [allocationMode, setAllocationMode] =
    useState<AssetAllocationMode>("peminjaman");
  const [picType, setPicType] = useState<InventoryPicType>("unassigned");
  const [assignedEmployeeId, setAssignedEmployeeId] = useState("");
  const [ownerDepartmentId, setOwnerDepartmentId] = useState("");
  const [maintenanceDepartmentId, setMaintenanceDepartmentId] = useState("");
  const [location, setLocation] = useState("");
  const [status, setStatus] = useState<AssetStatus>("tersedia");
  const [conditionNote, setConditionNote] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (editing) {
      setCode(editing.code);
      setName(editing.name);
      setCategoryId(editing.categoryId);
      setAllocationMode(editing.allocationMode);
      if (editing.assignedEmployeeId) {
        setPicType("employee");
        setAssignedEmployeeId(editing.assignedEmployeeId);
        setOwnerDepartmentId("");
      } else if (editing.ownerDepartmentId) {
        setPicType("department");
        setOwnerDepartmentId(editing.ownerDepartmentId);
        setAssignedEmployeeId("");
      } else {
        setPicType("unassigned");
        setAssignedEmployeeId("");
        setOwnerDepartmentId("");
      }
      setMaintenanceDepartmentId(editing.maintenanceDepartmentId ?? "");
      setLocation(editing.location ?? "");
      setStatus(editing.status);
      setConditionNote(editing.conditionNote ?? "");
    } else {
      setCode("");
      setName("");
      setCategoryId(categories[0]?.id ?? "");
      setAllocationMode("peminjaman");
      setPicType("unassigned");
      setAssignedEmployeeId("");
      setOwnerDepartmentId("");
      setMaintenanceDepartmentId("");
      setLocation("");
      setStatus("tersedia");
      setConditionNote("");
    }
    setFieldErrors({});
    setSummaryErrors([]);
  }, [open, editing, categories]);

  const isCurrentlyBorrowed = editing?.status === "dipinjam";

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: ErrorSummaryItem[] = [];

    if (code.trim().length < 3) {
      const msg = "Kode aset ERP wajib diisi minimal 3 karakter.";
      nextFieldErrors.code = msg;
      nextSummary.push({ fieldId: "asset-code", message: msg });
    }

    if (name.trim().length < 3) {
      const msg = "Nama aset wajib diisi minimal 3 karakter.";
      nextFieldErrors.name = msg;
      nextSummary.push({ fieldId: "asset-name", message: msg });
    }

    if (!categoryId) {
      const msg = "Pilih kategori aset terlebih dahulu.";
      nextFieldErrors.categoryId = msg;
      nextSummary.push({ fieldId: "asset-category", message: msg });
    }

    if (allocationMode === "inventaris") {
      if (picType === "employee" && !assignedEmployeeId) {
        const msg = "Pilih karyawan PIC untuk aset inventaris ini.";
        nextFieldErrors.assignedEmployeeId = msg;
        nextSummary.push({ fieldId: "asset-pic-employee", message: msg });
      }
      if (picType === "department" && !ownerDepartmentId) {
        const msg = "Pilih divisi PIC untuk aset fasilitas ini.";
        nextFieldErrors.ownerDepartmentId = msg;
        nextSummary.push({ fieldId: "asset-pic-department", message: msg });
      }
    }

    if (status === "rusak" && conditionNote.trim().length < 5) {
      const msg =
        "Isi catatan kondisi kerusakan minimal 5 karakter untuk aset rusak.";
      nextFieldErrors.conditionNote = msg;
      nextSummary.push({ fieldId: "asset-condition", message: msg });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);
    if (nextSummary.length > 0) {
      return;
    }

    onSaveAsset({
      id: editing?.id,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      categoryId,
      allocationMode: isCurrentlyBorrowed ? "peminjaman" : allocationMode,
      assignedEmployeeId:
        allocationMode === "inventaris" && picType === "employee"
          ? assignedEmployeeId || null
          : null,
      ownerDepartmentId:
        allocationMode === "inventaris" && picType === "department"
          ? ownerDepartmentId || null
          : null,
      maintenanceDepartmentId: maintenanceDepartmentId || null,
      location: location.trim() || null,
      status: isCurrentlyBorrowed ? "dipinjam" : status,
      conditionNote: conditionNote.trim(),
    });
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit Aset (${editing.code})` : "Tambah Aset Baru"}
      description="Gunakan kode unik yang selaras dengan master aset ERP."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} />

        <FormField
          id="asset-allocation-mode"
          label="Mode Aset"
          hint={
            isCurrentlyBorrowed
              ? "Aset sedang dipinjam; selesaikan pengembalian sebelum mengubah mode."
              : allocationMode === "inventaris"
                ? "Inventaris permanen tidak bisa diajukan pinjam pool, tanpa jatuh tempo & denda."
                : "Aset pool dapat dipinjam karyawan dengan jatuh tempo & aturan denda."
          }
          required
        >
          <Select
            id="asset-allocation-mode"
            value={allocationMode}
            disabled={isCurrentlyBorrowed}
            onChange={(e) =>
              setAllocationMode(e.target.value as AssetAllocationMode)
            }
          >
            <option value="peminjaman">Peminjaman Pool (Aset Pinjam)</option>
            <option value="inventaris">
              Inventaris Permanen / Fasilitas
            </option>
          </Select>
        </FormField>

        <FormField
          id="asset-code"
          label="Kode Aset ERP"
          hint="Contoh: AST-IT-004 atau INV-WH-001"
          required
          error={fieldErrors.code}
        >
          <Input
            id="asset-code"
            value={code}
            hasError={Boolean(fieldErrors.code)}
            onChange={(e) => setCode(e.target.value)}
            placeholder="AST-IT-004"
            className="font-mono uppercase"
            required
          />
        </FormField>

        <FormField
          id="asset-name"
          label="Nama Aset"
          required
          error={fieldErrors.name}
        >
          <Input
            id="asset-name"
            value={name}
            hasError={Boolean(fieldErrors.name)}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Laptop Kerja ThinkPad / Timbangan Gudang"
            required
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="asset-category"
            label="Kategori Aset"
            required
            error={fieldErrors.categoryId}
          >
            <Select
              id="asset-category"
              value={categoryId}
              hasError={Boolean(fieldErrors.categoryId)}
              onChange={(e) => setCategoryId(e.target.value)}
              required
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="asset-status"
            label="Status Kondisi"
            hint={
              isCurrentlyBorrowed
                ? "Aset sedang dipinjam; tidak dapat ditandai rusak."
                : undefined
            }
          >
            <Select
              id="asset-status"
              value={status}
              disabled={isCurrentlyBorrowed}
              onChange={(e) => setStatus(e.target.value as AssetStatus)}
            >
              <option value="tersedia">
                {allocationMode === "inventaris" ? "Baik / Aktif" : "Tersedia"}
              </option>
              {isCurrentlyBorrowed ? (
                <option value="dipinjam">Dipinjam</option>
              ) : null}
              <option value="rusak">Aset Rusak</option>
            </Select>
          </FormField>
        </div>

        <FormField
          id="asset-location"
          label="Lokasi Fisik"
          hint="Contoh: Meja Kerja WH-01, Gudang Utama Zona B, Pantry Lantai 2"
        >
          <Input
            id="asset-location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Lokasi penempatan fisik aset..."
          />
        </FormField>

        <FormField
          id="asset-maintenance-dept"
          label="Divisi Maintenance Default"
          hint={(() => {
            const selectedCat = categories.find((c) => c.id === categoryId);
            if (selectedCat?.maintenanceDepartmentName) {
              return `Default kategori: ${selectedCat.maintenanceDepartmentCode ?? ""} — ${selectedCat.maintenanceDepartmentName}. Pilih divisi lain untuk override khusus unit ini.`;
            }
            return "Opsional. Digunakan sebagai tujuan tiket perbaikan otomatis saat aset dilaporkan rusak.";
          })()}
        >
          <Select
            id="asset-maintenance-dept"
            value={maintenanceDepartmentId}
            onChange={(e) => setMaintenanceDepartmentId(e.target.value)}
          >
            <option value="">-- Ikuti default kategori aset --</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.code} — {dept.name}
              </option>
            ))}
          </Select>
        </FormField>

        {allocationMode === "inventaris" ? (
          <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <FormField
              id="asset-pic-type"
              label="Penanggung Jawab (PIC)"
              hint="PIC Karyawan wajib masuk Clearance Resign. PIC Divisi dipegang Lead aktif divisi."
            >
              <Select
                id="asset-pic-type"
                value={picType}
                onChange={(e) =>
                  setPicType(e.target.value as InventoryPicType)
                }
              >
                <option value="unassigned">
                  Belum Ditugaskan (Di Gudang)
                </option>
                <option value="employee">Karyawan (Inventaris Pribadi)</option>
                <option value="department">
                  Divisi (Aset Fasilitas → Lead Departemen)
                </option>
              </Select>
            </FormField>

            {picType === "employee" ? (
              <FormField
                id="asset-pic-employee"
                label="Pilih Karyawan PIC"
                required
                error={fieldErrors.assignedEmployeeId}
              >
                <Select
                  id="asset-pic-employee"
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
                id="asset-pic-department"
                label="Pilih Divisi PIC"
                required
                error={fieldErrors.ownerDepartmentId}
              >
                <Select
                  id="asset-pic-department"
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
          </div>
        ) : null}

        <FormField
          id="asset-condition"
          label="Catatan Kondisi"
          hint="Kelengkapan aksesoris atau detail kerusakan bila ada."
          required={status === "rusak"}
          error={fieldErrors.conditionNote}
        >
          <Textarea
            id="asset-condition"
            value={conditionNote}
            hasError={Boolean(fieldErrors.conditionNote)}
            onChange={(e) => setConditionNote(e.target.value)}
            placeholder="Contoh: Kondisi baik, lengkap dengan charger dan tas."
            rows={3}
          />
        </FormField>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit">
            {editing ? "Simpan Perubahan" : "Simpan Aset Baru"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
