"use client";

import { useActionState } from "react";
import { Button, ErrorSummary, FormField, Input, Modal } from "@/shared/ui";
import { resetEmployeePasswordAction } from "@/features/employees/actions";
import type { EmployeeActionState } from "@/features/employees/types";

const INITIAL_STATE: EmployeeActionState = {};

export function ResetPasswordModal({
  open,
  onClose,
  employeeId,
  employeeName,
  employeeNik,
}: {
  open: boolean;
  onClose: () => void;
  employeeId: string;
  employeeName: string;
  employeeNik: string;
}) {
  const boundAction = resetEmployeePasswordAction.bind(null, employeeId);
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

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Reset Password Karyawan"
      description={`${employeeName} (${employeeNik}) akan dikeluarkan dari semua perangkat dan wajib mengganti password saat login berikutnya.`}
    >
      <form action={formAction} noValidate className="space-y-4">
        <ErrorSummary errors={state.error ? [{ message: state.error }] : []} />
        <FormField
          id="temp-password"
          label="Password Sementara Baru"
          hint="Minimal 8 karakter, kombinasi huruf dan angka"
          required
        >
          <Input
            id="temp-password"
            name="newTemporaryPassword"
            type="password"
            autoComplete="new-password"
            required
          />
        </FormField>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            variant="danger"
            isLoading={isPending}
            loadingText="Mereset..."
          >
            Reset & Cabut Sesi
          </Button>
        </div>
      </form>
    </Modal>
  );
}
