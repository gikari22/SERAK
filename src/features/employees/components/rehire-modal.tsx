"use client";

import { useActionState } from "react";
import type {
  EmploymentStatus,
  RehireStatus,
} from "@/shared/constants/roles";
import {
  Button,
  ErrorSummary,
  FormField,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/shared/ui";
import { reactivateOrRehireAction } from "@/features/employees/actions";
import type {
  DepartmentOption,
  EmployeeActionState,
} from "@/features/employees/types";

const INITIAL_STATE: EmployeeActionState = {};

export function RehireModal({
  open,
  onClose,
  employeeId,
  employeeName,
  currentStatus,
  currentDepartmentId,
  rehireEligible,
  departments,
}: {
  open: boolean;
  onClose: () => void;
  employeeId: string;
  employeeName: string;
  currentStatus: EmploymentStatus;
  currentDepartmentId: string;
  rehireEligible: RehireStatus | null;
  departments: DepartmentOption[];
}) {
  const isRehire =
    currentStatus === "resigned" || currentStatus === "terminated";
  const boundAction = reactivateOrRehireAction.bind(null, employeeId);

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

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isRehire
          ? `Rehire ${employeeName} (Periode Kerja Baru)`
          : `Aktifkan Kembali ${employeeName}`
      }
      description={
        isRehire
          ? "Identitas lama diaktifkan ulang tanpa duplikat akun; riwayat periode sebelumnya tetap tersimpan terpisah."
          : "Akun dibuka kembali dari status dibekukan pada periode kerja yang sama."
      }
    >
      <form action={formAction} noValidate className="space-y-4">
        <ErrorSummary errors={state.error ? [{ message: state.error }] : []} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="rh-dept" label="Departemen" required>
            <Select
              id="rh-dept"
              name="departmentId"
              defaultValue={currentDepartmentId}
              required
            >
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name} ({dept.code})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="rh-date"
            label={isRehire ? "Tanggal Masuk Kembali" : "Tanggal Aktif"}
            required
          >
            <Input
              id="rh-date"
              name="joinDate"
              type="date"
              defaultValue={todayIso}
              required
            />
          </FormField>
        </div>

        {isRehire ? (
          <FormField id="rh-job" label="Jabatan Periode Baru (opsional)">
            <Input id="rh-job" name="jobTitle" placeholder="Staff Operasional" />
          </FormField>
        ) : null}

        <FormField
          id="rh-pass"
          label="Password Sementara Baru (opsional)"
          hint="Isi jika ingin sekaligus mereset password login karyawan"
        >
          <Input
            id="rh-pass"
            name="newTemporaryPassword"
            type="password"
            autoComplete="new-password"
          />
        </FormField>

        {isRehire && rehireEligible === "not_eligible" ? (
          <FormField
            id="rh-override"
            label="Catatan Persetujuan Override (Wajib)"
            hint="Status sebelumnya 'Tidak Direkomendasikan'. Catat alasan/persetujuan pimpinan untuk rehire."
            required
          >
            <Textarea
              id="rh-override"
              name="overrideNotEligibleNote"
              required
            />
          </FormField>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" isLoading={isPending} loadingText="Memproses...">
            {isRehire ? "Proses Rehire" : "Aktifkan Akun"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
