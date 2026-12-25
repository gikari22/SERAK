"use client";

import { useActionState } from "react";
import { FloppyDisk } from "@phosphor-icons/react/ssr";
import type { TicketSlaHoursSetting } from "@/shared/constants/defaults";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorSummary,
  FormField,
  Input,
} from "@/shared/ui";
import { saveTicketSlaAction } from "@/features/settings/actions";
import type { SettingsActionState } from "@/features/settings/types";

const INITIAL_STATE: SettingsActionState = {};

export function TicketSlaForm({
  initialSla,
}: {
  initialSla: TicketSlaHoursSetting;
}) {
  const [state, formAction, isPending] = useActionState(
    saveTicketSlaAction,
    INITIAL_STATE,
  );

  return (
    <Card>
      <CardHeader>
        <h2 className="font-heading text-lg font-semibold text-slate-900">
          Target SLA Tiket Antar Divisi (jam)
        </h2>
        <p className="mt-0.5 text-sm text-slate-600">
          Menentukan batas waktu penyelesaian tiket berdasarkan tingkat
          prioritas. Urutan wajib: Darurat ≤ Tinggi ≤ Normal ≤ Rendah.
        </p>
      </CardHeader>
      <CardBody>
        <form action={formAction} noValidate className="space-y-4">
          <ErrorSummary
            title="Gagal menyimpan SLA tiket"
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
            <FormField id="sla-urgent" label="Darurat / Urgent (jam)" required>
              <Input
                id="sla-urgent"
                name="urgent"
                type="number"
                inputMode="numeric"
                min={1}
                defaultValue={initialSla.urgent}
                className="font-mono"
                required
              />
            </FormField>
            <FormField id="sla-high" label="Tinggi / High (jam)" required>
              <Input
                id="sla-high"
                name="high"
                type="number"
                inputMode="numeric"
                min={1}
                defaultValue={initialSla.high}
                className="font-mono"
                required
              />
            </FormField>
            <FormField id="sla-medium" label="Normal / Medium (jam)" required>
              <Input
                id="sla-medium"
                name="medium"
                type="number"
                inputMode="numeric"
                min={1}
                defaultValue={initialSla.medium}
                className="font-mono"
                required
              />
            </FormField>
            <FormField id="sla-low" label="Rendah / Low (jam)" required>
              <Input
                id="sla-low"
                name="low"
                type="number"
                inputMode="numeric"
                min={1}
                defaultValue={initialSla.low}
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
              <span>Simpan Target SLA</span>
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
