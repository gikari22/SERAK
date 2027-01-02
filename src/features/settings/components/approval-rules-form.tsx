"use client";

import { useActionState, useState } from "react";
import {
  ArrowCircleUpRight,
  CheckCircle,
  FloppyDisk,
  Play,
  WarningCircle,
} from "@phosphor-icons/react/ssr";
import { formatDateTimeWib } from "@/shared/lib/format";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorSummary,
  FormField,
  Input,
} from "@/shared/ui";
import type { ApprovalEscalationSweepResult } from "@/features/approvals/escalation";
import {
  saveApprovalRulesAction,
  triggerApprovalEscalationSweepAction,
} from "@/features/settings/actions";
import {
  REQUEST_TYPE_LABELS,
  type ApprovalRuleRecord,
  type SettingsActionState,
} from "@/features/settings/types";

const INITIAL_STATE: SettingsActionState = {};

export function ApprovalRulesForm({
  rules,
  canRunSweep = true,
}: {
  rules: ApprovalRuleRecord[];
  canRunSweep?: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    saveApprovalRulesAction,
    INITIAL_STATE,
  );
  const [isSweeping, setIsSweeping] = useState(false);
  const [sweepMessage, setSweepMessage] = useState<string | null>(null);
  const [sweepError, setSweepError] = useState<string | null>(null);
  const [sweepResult, setSweepResult] =
    useState<ApprovalEscalationSweepResult | null>(null);

  async function handleRunSweep() {
    setIsSweeping(true);
    setSweepMessage(null);
    setSweepError(null);
    try {
      const res = await triggerApprovalEscalationSweepAction();
      if (!res.ok) {
        setSweepError(res.error);
        return;
      }
      setSweepMessage(res.message);
      setSweepResult(res.data);
    } finally {
      setIsSweeping(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-semibold text-slate-900">
              Aturan Approval & SLA Eskalasi (Lead → HR)
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Atur batas jam peringatan dan SLA eskalasi otomatis (1–720 jam)
              per jenis pengajuan. Pengajuan melewati batas SLA akan otomatis
              tembus ke antrean HR melalui cron per jam atau tombol sweep
              manual.
            </p>
          </div>

          {canRunSweep ? (
            <Button
              type="button"
              variant="secondary"
              isLoading={isSweeping}
              loadingText="Memindai..."
              onClick={handleRunSweep}
            >
              <Play size={16} weight="fill" aria-hidden="true" />
              <span>Jalankan Sweep Eskalasi</span>
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardBody className="space-y-5">
        {sweepError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-l-[3px] border-red-300 border-l-red-700 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            <WarningCircle
              size={18}
              weight="regular"
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-red-700"
            />
            <span>{sweepError}</span>
          </div>
        ) : null}

        {sweepMessage ? (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-l-[3px] border-teal-300 border-l-teal-700 bg-teal-50 px-4 py-3 text-sm text-teal-950"
          >
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle
                size={18}
                weight="fill"
                aria-hidden="true"
                className="shrink-0 text-teal-700"
              />
              <span>{sweepMessage}</span>
            </div>
            {sweepResult ? (
              <div className="space-y-1.5 pl-6 text-xs text-slate-700">
                <p className="font-mono tabular-nums">
                  Waktu sweep: {formatDateTimeWib(sweepResult.sweptAt)} ·
                  Dipindai: {sweepResult.scannedCount} · Tereskalasi:{" "}
                  {sweepResult.escalatedCount}
                </p>
                {sweepResult.escalatedItems.length > 0 ? (
                  <ul className="space-y-1 pt-1">
                    {sweepResult.escalatedItems.map((item) => (
                      <li
                        key={item.requestId}
                        className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums text-orange-950"
                      >
                        <ArrowCircleUpRight
                          size={13}
                          weight="regular"
                          aria-hidden="true"
                          className="text-orange-700"
                        />
                        <strong>{item.requestNo}</strong>
                        <span className="font-sans text-slate-700">
                          ({item.requesterName}) — melewati batas{" "}
                          {formatDateTimeWib(item.deadlineAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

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
                className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 md:grid-cols-12 md:items-end"
              >
                <div className="md:col-span-4">
                  <p className="text-base font-semibold text-slate-900">
                    {REQUEST_TYPE_LABELS[rule.requestType]}
                  </p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-600">
                    SLA aktif: {rule.escalationHours} jam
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
                      max={719}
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
                    label="SLA Eskalasi ke HR (jam, 1–720)"
                    required
                  >
                    <Input
                      id={`escalateHours_${rule.requestType}`}
                      name={`escalateHours_${rule.requestType}`}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={720}
                      step={1}
                      defaultValue={
                        rule.escalationHours ||
                        Math.round(rule.escalateAfterMinutes / 60)
                      }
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
