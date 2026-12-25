"use client";

import { useActionState } from "react";
import { FloppyDisk } from "@phosphor-icons/react/ssr";
import type { AssetLoanPolicySetting } from "@/shared/constants/defaults";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorSummary,
  FormField,
  Input,
} from "@/shared/ui";
import { saveAssetPolicyAction } from "@/features/settings/actions";
import type { SettingsActionState } from "@/features/settings/types";

const INITIAL_STATE: SettingsActionState = {};

export function AssetPolicyForm({
  initialPolicy,
}: {
  initialPolicy: AssetLoanPolicySetting;
}) {
  const [state, formAction, isPending] = useActionState(
    saveAssetPolicyAction,
    INITIAL_STATE,
  );

  return (
    <Card>
      <CardHeader>
        <h2 className="font-heading text-lg font-semibold text-slate-900">
          Kebijakan Peminjaman Aset (Default Global)
        </h2>
        <p className="mt-0.5 text-sm text-slate-600">
          Dipakai otomatis untuk semua kategori aset yang tidak memiliki
          pengaturan override khusus.
        </p>
      </CardHeader>
      <CardBody>
        <form action={formAction} noValidate className="space-y-4">
          <ErrorSummary
            title="Gagal menyimpan kebijakan aset"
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

          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5">
            <input
              type="checkbox"
              name="fineEnabled"
              defaultChecked={initialPolicy.fineEnabled}
              className="h-5 w-5 accent-teal-700"
            />
            <span className="text-sm font-semibold text-slate-900">
              Aktifkan denda keterlambatan pengembalian aset
            </span>
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField
              id="defaultDailyFine"
              label="Tarif Denda / Hari (Rp)"
              required
            >
              <Input
                id="defaultDailyFine"
                name="defaultDailyFine"
                type="number"
                inputMode="numeric"
                min={0}
                step={500}
                defaultValue={initialPolicy.defaultDailyFine}
                className="font-mono"
                required
              />
            </FormField>

            <FormField id="maxLoanDays" label="Maks. Lama Pinjam (hari)" required>
              <Input
                id="maxLoanDays"
                name="maxLoanDays"
                type="number"
                inputMode="numeric"
                min={1}
                max={90}
                defaultValue={initialPolicy.maxLoanDays}
                className="font-mono"
                required
              />
            </FormField>

            <FormField
              id="gracePeriodDays"
              label="Masa Tenggang (hari)"
              hint="0 = langsung dihitung terlambat H+1"
              required
            >
              <Input
                id="gracePeriodDays"
                name="gracePeriodDays"
                type="number"
                inputMode="numeric"
                min={0}
                max={30}
                defaultValue={initialPolicy.gracePeriodDays}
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
              <span>Simpan Kebijakan Global</span>
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
