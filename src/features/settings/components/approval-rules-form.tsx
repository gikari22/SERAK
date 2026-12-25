"use client";

import { useActionState } from "react";
import { FloppyDisk } from "@phosphor-icons/react/ssr";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorSummary,
  FormField,
  Input,
} from "@/shared/ui";
import { saveApprovalRulesAction } from "@/features/settings/actions";
import {
  REQUEST_TYPE_LABELS,
  type ApprovalRuleRecord,
  type SettingsActionState,
} from "@/features/settings/types";

const INITIAL_STATE: SettingsActionState = {};

export function ApprovalRulesForm({
  rules,
}: {
  rules: ApprovalRuleRecord[];
}) {
  const [state, formAction, isPending] = useActionState(
    saveApprovalRulesAction,
    INITIAL_STATE,
  );

  return (
    <Card>
      <CardHeader>
        <h2 className="font-heading text-lg font-semibold text-slate-900">
          Durasi Peringatan & Eskalasi Approval (Lead → HR)
        </h2>
        <p className="mt-0.5 text-sm text-slate-600">
          Batas jam fleksibel per jenis pengajuan. Bila Atasan belum merespons
          hingga batas eskalasi, pengajuan otomatis tembus ke antrean HR.
        </p>
      </CardHeader>
      <CardBody>
        <form action={formAction} noValidate className="space-y-4">
          <ErrorSummary
            title="Gagal menyimpan aturan eskalasi"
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

          <div className="space-y-3">
            {rules.map((rule) => (
              <div
                key={rule.requestType}
                className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-12 md:items-end"
              >
                <div className="md:col-span-4">
                  <p className="text-base font-semibold text-slate-900">
                    {REQUEST_TYPE_LABELS[rule.requestType]}
                  </p>
                  <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      name={`isActive_${rule.requestType}`}
                      defaultChecked={rule.isActive}
                      className="h-4 w-4 accent-teal-700"
                    />
                    <span>Eskalasi otomatis aktif</span>
                  </label>
                </div>

                <div className="md:col-span-4">
                  <FormField
                    id={`warningHours_${rule.requestType}`}
                    label="Peringatan ke Lead (jam)"
                    required
                  >
                    <Input
                      id={`warningHours_${rule.requestType}`}
                      name={`warningHours_${rule.requestType}`}
                      type="number"
                      inputMode="decimal"
                      min={0.25}
                      step={0.25}
                      defaultValue={rule.warningAfterMinutes / 60}
                      className="font-mono"
                      required
                    />
                  </FormField>
                </div>

                <div className="md:col-span-4">
                  <FormField
                    id={`escalateHours_${rule.requestType}`}
                    label="Tembus ke HR (jam)"
                    required
                  >
                    <Input
                      id={`escalateHours_${rule.requestType}`}
                      name={`escalateHours_${rule.requestType}`}
                      type="number"
                      inputMode="decimal"
                      min={0.5}
                      step={0.25}
                      defaultValue={rule.escalateAfterMinutes / 60}
                      className="font-mono"
                      required
                    />
                  </FormField>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              isLoading={isPending}
              loadingText="Menyimpan..."
            >
              <FloppyDisk size={18} weight="regular" aria-hidden="true" />
              <span>Simpan Aturan Eskalasi</span>
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
