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
  SoftwareSubscriptionRecord,
  SubscriptionBillingCycle,
  SubscriptionStatus,
} from "@/features/subscriptions/types";

export interface SubscriptionFormPayload {
  id?: string;
  name: string;
  vendor: string;
  category: string;
  billingCycle: SubscriptionBillingCycle;
  costPerCycle: number;
  currency: string;
  totalSeats: number;
  renewalDate: string;
  ownerDepartmentId: string;
  picEmployeeId: string | null;
  status: SubscriptionStatus;
  notes: string | null;
}

export interface SubscriptionFormModalProps {
  open: boolean;
  onClose: () => void;
  editing: SoftwareSubscriptionRecord | null;
  departments: readonly DepartmentOption[];
  employees: readonly ApproverOption[];
  todayIso: string;
  isSubmitting?: boolean;
  onSaveSubscription: (
    payload: SubscriptionFormPayload,
  ) => void | Promise<void>;
}

const DEFAULT_SAAS_CATEGORIES = [
  "Produktivitas & Email",
  "Desain & Produk",
  "Engineering & DevOps",
  "Komunikasi Tim",
  "Keuangan & ERP",
  "Keamanan & Cloud",
  "Lainnya",
];

export function SubscriptionFormModal({
  open,
  onClose,
  editing,
  departments,
  employees,
  todayIso,
  isSubmitting = false,
  onSaveSubscription,
}: SubscriptionFormModalProps) {
  const [name, setName] = useState("");
  const [vendor, setVendor] = useState("");
  const [category, setCategory] = useState(DEFAULT_SAAS_CATEGORIES[0]);
  const [billingCycle, setBillingCycle] =
    useState<SubscriptionBillingCycle>("monthly");
  const [costPerCycle, setCostPerCycle] = useState("0");
  const [totalSeats, setTotalSeats] = useState("5");
  const [renewalDate, setRenewalDate] = useState(todayIso);
  const [ownerDepartmentId, setOwnerDepartmentId] = useState("");
  const [picEmployeeId, setPicEmployeeId] = useState("");
  const [status, setStatus] = useState<SubscriptionStatus>("active");
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setVendor(editing.vendor);
      setCategory(editing.category);
      setBillingCycle(editing.billingCycle);
      setCostPerCycle(String(editing.costPerCycle));
      setTotalSeats(String(editing.totalSeats));
      setRenewalDate(editing.renewalDate);
      setOwnerDepartmentId(editing.ownerDepartmentId);
      setPicEmployeeId(editing.picEmployeeId ?? "");
      setStatus(editing.status);
      setNotes(editing.notes ?? "");
    } else {
      setName("");
      setVendor("");
      setCategory(DEFAULT_SAAS_CATEGORIES[0]);
      setBillingCycle("monthly");
      setCostPerCycle("");
      setTotalSeats("5");
      setRenewalDate(todayIso);
      setOwnerDepartmentId(departments[0]?.id ?? "");
      setPicEmployeeId("");
      setStatus("active");
      setNotes("");
    }
    setFieldErrors({});
    setSummaryErrors([]);
  }, [open, editing, departments, todayIso]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: ErrorSummaryItem[] = [];

    if (name.trim().length < 2) {
      const msg = "Nama aplikasi/langganan minimal 2 karakter.";
      nextFieldErrors.name = msg;
      nextSummary.push({ fieldId: "sub-name", message: msg });
    }
    if (vendor.trim().length < 2) {
      const msg = "Nama vendor minimal 2 karakter.";
      nextFieldErrors.vendor = msg;
      nextSummary.push({ fieldId: "sub-vendor", message: msg });
    }
    const parsedCost = Number(costPerCycle);
    if (
      costPerCycle.trim() === "" ||
      !Number.isInteger(parsedCost) ||
      parsedCost < 0
    ) {
      const msg = "Biaya per siklus harus bilangan bulat >= 0 (Rupiah).";
      nextFieldErrors.costPerCycle = msg;
      nextSummary.push({ fieldId: "sub-cost", message: msg });
    }
    const parsedSeats = Number(totalSeats);
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1) {
      const msg = "Total seat minimal 1.";
      nextFieldErrors.totalSeats = msg;
      nextSummary.push({ fieldId: "sub-seats", message: msg });
    } else if (editing && parsedSeats < editing.activeSeatsCount) {
      const msg = `Total seat tidak boleh kurang dari seat aktif saat ini (${editing.activeSeatsCount}).`;
      nextFieldErrors.totalSeats = msg;
      nextSummary.push({ fieldId: "sub-seats", message: msg });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(renewalDate)) {
      const msg = "Tanggal jatuh tempo perpanjangan wajib diisi.";
      nextFieldErrors.renewalDate = msg;
      nextSummary.push({ fieldId: "sub-renewal", message: msg });
    }
    if (!ownerDepartmentId) {
      const msg = "Pilih divisi pemilik langganan.";
      nextFieldErrors.ownerDepartmentId = msg;
      nextSummary.push({ fieldId: "sub-dept", message: msg });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);
    if (nextSummary.length > 0) {
      return;
    }

    await onSaveSubscription({
      id: editing?.id,
      name: name.trim(),
      vendor: vendor.trim(),
      category: category.trim(),
      billingCycle,
      costPerCycle: parsedCost,
      currency: "IDR",
      totalSeats: parsedSeats,
      renewalDate,
      ownerDepartmentId,
      picEmployeeId: picEmployeeId || null,
      status,
      notes: notes.trim() || null,
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit SaaS (${editing.name})` : "Tambah Langganan SaaS"}
      description="Catat lisensi perangkat lunak perusahaan, kuota seat, biaya Rupiah, dan jadwal perpanjangan."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="sub-name"
            label="Nama Aplikasi / Paket"
            required
            error={fieldErrors.name}
          >
            <Input
              id="sub-name"
              value={name}
              hasError={Boolean(fieldErrors.name)}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Google Workspace Business"
              required
            />
          </FormField>

          <FormField
            id="sub-vendor"
            label="Vendor / Penyedia"
            required
            error={fieldErrors.vendor}
          >
            <Input
              id="sub-vendor"
              value={vendor}
              hasError={Boolean(fieldErrors.vendor)}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="Contoh: Google Cloud"
              required
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="sub-category" label="Kategori" required>
            <Select
              id="sub-category"
              value={
                DEFAULT_SAAS_CATEGORIES.includes(category)
                  ? category
                  : "Lainnya"
              }
              onChange={(e) => setCategory(e.target.value)}
            >
              {DEFAULT_SAAS_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField id="sub-status" label="Status Langganan" required>
            <Select
              id="sub-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}
            >
              <option value="active">Aktif</option>
              <option value="paused">Dijeda (Paused)</option>
              <option value="cancelled">Dihentikan (Cancelled)</option>
            </Select>
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField id="sub-cycle" label="Siklus Tagihan" required>
            <Select
              id="sub-cycle"
              value={billingCycle}
              onChange={(e) =>
                setBillingCycle(e.target.value as SubscriptionBillingCycle)
              }
            >
              <option value="monthly">Bulanan</option>
              <option value="quarterly">Kuartalan (3 Bln)</option>
              <option value="yearly">Tahunan (12 Bln)</option>
            </Select>
          </FormField>

          <FormField
            id="sub-cost"
            label="Biaya / Siklus (Rp)"
            required
            error={fieldErrors.costPerCycle}
          >
            <Input
              id="sub-cost"
              type="number"
              inputMode="numeric"
              min={0}
              value={costPerCycle}
              hasError={Boolean(fieldErrors.costPerCycle)}
              onChange={(e) => setCostPerCycle(e.target.value)}
              placeholder="2500000"
              className="font-mono"
              required
            />
          </FormField>

          <FormField
            id="sub-seats"
            label="Total Kuota Seat"
            required
            error={fieldErrors.totalSeats}
          >
            <Input
              id="sub-seats"
              type="number"
              inputMode="numeric"
              min={editing?.activeSeatsCount ? Math.max(1, editing.activeSeatsCount) : 1}
              value={totalSeats}
              hasError={Boolean(fieldErrors.totalSeats)}
              onChange={(e) => setTotalSeats(e.target.value)}
              className="font-mono"
              required
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="sub-renewal"
            label="Tanggal Jatuh Tempo (Renewal)"
            hint="Reminder otomatis tampil saat H-7."
            required
            error={fieldErrors.renewalDate}
          >
            <Input
              id="sub-renewal"
              type="date"
              value={renewalDate}
              hasError={Boolean(fieldErrors.renewalDate)}
              onChange={(e) => setRenewalDate(e.target.value)}
              className="font-mono"
              required
            />
          </FormField>

          <FormField
            id="sub-dept"
            label="Divisi Pemilik"
            required
            error={fieldErrors.ownerDepartmentId}
          >
            <Select
              id="sub-dept"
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
        </div>

        <FormField id="sub-pic" label="PIC Pengelola (Opsional)">
          <Select
            id="sub-pic"
            value={picEmployeeId}
            onChange={(e) => setPicEmployeeId(e.target.value)}
          >
            <option value="">-- Belum ditetapkan --</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName} ({emp.nik}) — {emp.departmentName}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField id="sub-notes" label="Catatan (Opsional)">
          <Textarea
            id="sub-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Nomor kontrak, metode pembayaran kartu korporat, atau cakupan paket..."
            rows={2}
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
            isLoading={isSubmitting}
            loadingText="Menyimpan..."
          >
            {editing ? "Simpan Perubahan" : "Tambah Langganan"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
