"use client";

import { useActionState } from "react";
import { FloppyDisk } from "@phosphor-icons/react/ssr";
import type { HrCompensationPolicySetting } from "@/shared/constants/defaults";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorSummary,
  FormField,
  Input,
} from "@/shared/ui";
import { saveHrCompensationPolicyAction } from "@/features/settings/actions";
import type { SettingsActionState } from "@/features/settings/types";

const INITIAL_STATE: SettingsActionState = {};

export function HrPolicyForm({
  initialPolicy,
}: {
  initialPolicy: HrCompensationPolicySetting;
}) {
  const [state, formAction, isPending] = useActionState(
    saveHrCompensationPolicyAction,
    INITIAL_STATE,
  );

  return (
    <Card>
      <CardHeader>
        <h2 className="font-heading text-lg font-semibold text-slate-900">
          Kebijakan HR & Tutup Buku
        </h2>
        <p className="mt-0.5 text-sm text-slate-600">
          Atur tarif estimasi lembur (SPL) per jam menurut jenis kontrak serta
          tanggal tutup buku bulanan (cut-off) untuk rekap & cetak slip SPL
          karyawan.
        </p>
      </CardHeader>
      <CardBody>
        <form action={formAction} noValidate className="space-y-4">
          <ErrorSummary
            title="Gagal menyimpan kebijakan HR"
            errors={state.error ? [{ message: state.error }] : []}
          />
          {state.success ? (
            <div
              role="status"
              className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
            >
              {state.success}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField
              id="payrollCutoffDay"
              label="Tanggal Tutup Buku (1–31)"
              hint="Default 30. Otomatis menyesuaikan akhir bulan pendek (mis. Feb 28/29)."
              required
            >
              <Input
                id="payrollCutoffDay"
                name="payrollCutoffDay"
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                step={1}
                defaultValue={initialPolicy.payrollCutoffDay}
                className="font-mono"
                required
              />
            </FormField>

            <FormField
              id="harianLepasOvertimeRate"
              label="Tarif Lembur Harian Lepas (Rp/jam)"
              required
            >
              <Input
                id="harianLepasOvertimeRate"
                name="harianLepasOvertimeRate"
                type="number"
                inputMode="numeric"
                min={0}
                step={500}
                defaultValue={
                  initialPolicy.byContractType.harian_lepas.overtimeHourlyRate
                }
                className="font-mono"
                required
              />
            </FormField>

            <FormField
              id="pkwtOvertimeRate"
              label="Tarif Lembur PKWT (Rp/jam)"
              required
            >
              <Input
                id="pkwtOvertimeRate"
                name="pkwtOvertimeRate"
                type="number"
                inputMode="numeric"
                min={0}
                step={500}
                defaultValue={
                  initialPolicy.byContractType.pkwt.overtimeHourlyRate
                }
                className="font-mono"
                required
              />
            </FormField>

            <FormField
              id="pkwttOvertimeRate"
              label="Tarif Lembur PKWTT (Rp/jam)"
              required
            >
              <Input
                id="pkwttOvertimeRate"
                name="pkwttOvertimeRate"
                type="number"
                inputMode="numeric"
                min={0}
                step={500}
                defaultValue={
                  initialPolicy.byContractType.pkwtt.overtimeHourlyRate
                }
                className="font-mono"
                required
              />
            </FormField>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              isLoading={isPending}
              loadingText="Menyimpan..."
            >
              <FloppyDisk size={18} weight="regular" aria-hidden="true" />
              <span>Simpan Kebijakan HR</span>
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
