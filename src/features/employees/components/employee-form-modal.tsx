"use client";

import { useActionState } from "react";
import {
  CONTRACT_TYPE_LABELS,
  EMPLOYMENT_CONTRACT_TYPES,
} from "@/shared/constants/defaults";
import type { UserRole } from "@/shared/constants/roles";
import { isDemoMode } from "@/shared/lib/demo";
import { ROLE_LABELS } from "@/shared/lib/format";
import {
  Button,
  ErrorSummary,
  FormField,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/shared/ui";
import {
  createEmployeeAction,
  updateEmployeeAction,
} from "@/features/employees/actions";
import type {
  ApproverOption,
  DepartmentOption,
  EmployeeActionState,
  EmployeeDetailBundle,
} from "@/features/employees/types";

const INITIAL_STATE: EmployeeActionState = {};

export function EmployeeFormModal({
  open,
  onClose,
  actorRole,
  departments,
  approvers,
  editing,
  onDemoSuccess,
}: {
  open: boolean;
  onClose: () => void;
  actorRole: UserRole;
  departments: DepartmentOption[];
  approvers: ApproverOption[];
  editing?: EmployeeDetailBundle["employee"] | null;
  onDemoSuccess?: (formData: FormData, message: string) => void;
}) {
  const boundAction = editing
    ? updateEmployeeAction.bind(null, editing.id)
    : createEmployeeAction;

  const [state, formAction, isPending] = useActionState(
    async (prev: EmployeeActionState, formData: FormData) => {
      const result = await boundAction(prev, formData);
      if (result.success) {
        if (isDemoMode() && onDemoSuccess) {
          onDemoSuccess(formData, result.success);
        }
        onClose();
      }
      return result;
    },
    INITIAL_STATE,
  );

  const allowedRoles: UserRole[] =
    actorRole === "admin"
      ? ["employee", "lead", "hr_ga", "admin"]
      : ["employee", "lead", "hr_ga"];

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit Karyawan (${editing.nik})` : "Tambah Karyawan Baru"}
      description={
        editing
          ? "Perbarui profil, departemen, atasan langsung, atau catatan HR."
          : "Karyawan baru otomatis wajib mengganti password awal saat login pertama."
      }
      maxWidthClass="max-w-xl"
    >
      <form action={formAction} noValidate className="space-y-4">
        <ErrorSummary errors={state.error ? [{ message: state.error }] : []} />

        {!editing ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id="emp-nik"
              label="NIK"
              hint="Huruf/angka unik (login via NIK)"
              required
            >
              <Input
                id="emp-nik"
                name="nik"
                placeholder="KRY002"
                className="font-mono uppercase"
                required
              />
            </FormField>
            <FormField id="emp-erp" label="ID Karyawan ERP (opsional)">
              <Input id="emp-erp" name="erpEmployeeId" className="font-mono" />
            </FormField>
          </div>
        ) : (
          <FormField id="emp-erp" label="ID Karyawan ERP (opsional)">
            <Input
              id="emp-erp"
              name="erpEmployeeId"
              defaultValue={editing.erpEmployeeId ?? ""}
              className="font-mono"
            />
          </FormField>
        )}

        <FormField id="emp-name" label="Nama Lengkap" required>
          <Input
            id="emp-name"
            name="fullName"
            defaultValue={editing?.fullName ?? ""}
            required
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="emp-email"
            label="Email Kantor (opsional)"
            hint="Boleh kosong untuk staf lapangan"
          >
            <Input
              id="emp-email"
              name="email"
              type="email"
              defaultValue={editing?.email ?? ""}
              placeholder="nama@perusahaan.co.id"
            />
          </FormField>
          <FormField id="emp-phone" label="No. HP / WhatsApp">
            <Input
              id="emp-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              defaultValue={editing?.phone ?? ""}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="emp-dept" label="Departemen" required>
            <Select
              id="emp-dept"
              name="departmentId"
              defaultValue={editing?.departmentId ?? departments[0]?.id ?? ""}
              required
            >
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name} ({dept.code})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField id="emp-role" label="Role Akses" required>
            <Select
              id="emp-role"
              name="role"
              defaultValue={editing?.role ?? "employee"}
              required
            >
              {allowedRoles.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="emp-contract" label="Jenis Kontrak Kerja" required>
            <Select
              id="emp-contract"
              name="contractType"
              defaultValue={editing?.contractType ?? "pkwt"}
              required
            >
              {EMPLOYMENT_CONTRACT_TYPES.map((ct) => (
                <option key={ct} value={ct}>
                  {CONTRACT_TYPE_LABELS[ct]}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField id="emp-manager" label="Atasan Langsung / Lead (opsional)">
            <Select
              id="emp-manager"
              name="managerId"
              defaultValue={editing?.managerId ?? ""}
            >
              <option value="">-- Belum ditetapkan --</option>
              {approvers
                .filter((a) => a.id !== editing?.id)
                .map((approver) => (
                  <option key={approver.id} value={approver.id}>
                    {approver.fullName} ({approver.nik}) — {approver.departmentName}
                  </option>
                ))}
            </Select>
          </FormField>
        </div>

        {!editing ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="emp-job" label="Jabatan Awal (opsional)">
                <Input id="emp-job" name="jobTitle" placeholder="Operator Gudang" />
              </FormField>
              <FormField id="emp-join" label="Tanggal Masuk" required>
                <Input
                  id="emp-join"
                  name="currentJoinDate"
                  type="date"
                  defaultValue={todayIso}
                  required
                />
              </FormField>
            </div>
            <FormField
              id="emp-pass"
              label="Password Awal Sementara"
              hint="Minimal 8 karakter, kombinasi huruf dan angka"
              required
            >
              <Input
                id="emp-pass"
                name="initialPassword"
                type="password"
                autoComplete="new-password"
                required
              />
            </FormField>
          </>
        ) : (
          <FormField
            id="emp-hrnotes"
            label="Catatan Internal HR (Privat)"
            hint="Hanya dapat dilihat oleh HR/GA dan Admin IT"
          >
            <Textarea
              id="emp-hrnotes"
              name="hrNotes"
              defaultValue={editing.hrNotes ?? ""}
              rows={3}
            />
          </FormField>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" isLoading={isPending} loadingText="Menyimpan...">
            {editing ? "Simpan Perubahan" : "Tambah Karyawan"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
