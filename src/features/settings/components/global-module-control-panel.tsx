"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowCounterClockwise,
  CalendarBlank,
  ChartBar,
  ChatCircleText,
  CheckCircle,
  CheckSquareOffset,
  FloppyDisk,
  LockKey,
  Megaphone,
  Package,
  ShieldCheck,
  Ticket,
  XCircle,
} from "@phosphor-icons/react/ssr";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorSummary,
} from "@/shared/ui";
import { updateEnabledModulesAction } from "@/features/feature-flags/actions";
import {
  CORE_MODULES,
  DEFAULT_ENABLED_MODULES,
  TOGGLEABLE_MODULE_KEYS,
  TOGGLEABLE_MODULES,
  type EnabledModulesMap,
  type ToggleableModuleKey,
} from "@/features/feature-flags/helpers";

function ModuleIcon({
  moduleKey,
  enabled,
}: {
  moduleKey: ToggleableModuleKey;
  enabled: boolean;
}) {
  const props = {
    size: 20,
    weight: enabled ? ("fill" as const) : ("regular" as const),
    "aria-hidden": true,
    className: enabled ? "shrink-0 text-teal-700" : "shrink-0 text-slate-500",
  };

  switch (moduleKey) {
    case "hr_requests":
      return <CalendarBlank {...props} />;
    case "approvals":
      return <CheckSquareOffset {...props} />;
    case "assets":
      return <Package {...props} />;
    case "tickets":
      return <Ticket {...props} />;
    case "announcements":
      return <Megaphone {...props} />;
    case "analytics":
      return <ChartBar {...props} />;
    case "chatter":
      return <ChatCircleText {...props} />;
  }
}

export interface GlobalModuleControlPanelProps {
  initialModules: EnabledModulesMap;
  canEdit: boolean;
}

export function GlobalModuleControlPanel({
  initialModules,
  canEdit,
}: GlobalModuleControlPanelProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<EnabledModulesMap>(initialModules);
  const [savedSnapshot, setSavedSnapshot] =
    useState<EnabledModulesMap>(initialModules);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setDraft(initialModules);
    setSavedSnapshot(initialModules);
  }, [initialModules]);

  const activeCount = TOGGLEABLE_MODULE_KEYS.filter((key) => draft[key]).length;
  const allEnabled = activeCount === TOGGLEABLE_MODULE_KEYS.length;
  const hasUnsavedChanges = TOGGLEABLE_MODULE_KEYS.some(
    (key) => draft[key] !== savedSnapshot[key],
  );

  function handleToggle(key: ToggleableModuleKey) {
    if (!canEdit || isPending) {
      return;
    }
    setSuccessMessage(null);
    setErrorMessage(null);
    setDraft((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function handleEnableAll() {
    if (!canEdit || isPending) {
      return;
    }
    setSuccessMessage(null);
    setErrorMessage(null);
    setDraft({ ...DEFAULT_ENABLED_MODULES });
  }

  function handleSave() {
    if (!canEdit || isPending) {
      return;
    }
    setSuccessMessage(null);
    setErrorMessage(null);

    startTransition(async () => {
      try {
        const result = await updateEnabledModulesAction(draft);
        setDraft(result.enabledModules);
        setSavedSnapshot(result.enabledModules);
        setSuccessMessage(result.message);
        router.refresh();
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Gagal menyimpan status modul global.",
        );
      }
    });
  }

  return (
    <Card className="border-l-[3px] border-l-teal-700">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-lg font-semibold text-slate-900">
                Kontrol Modul Global (Owner Sistem)
              </h2>
              <span className="inline-flex items-center rounded-md border border-slate-300 bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-slate-800">
                {activeCount}/{TOGGLEABLE_MODULE_KEYS.length} Aktif
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Kendalikan ketersediaan fitur opsional di seluruh organisasi secara
              instan. Menu navigasi, akses cepat, halaman, dan API modul nonaktif
              otomatis dikunci.
            </p>
          </div>

          {canEdit ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-teal-700 bg-teal-50 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-teal-900">
              <ShieldCheck size={15} weight="fill" aria-hidden="true" />
              <span>Akses Owner Sistem</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500 bg-amber-50 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-amber-950">
              <LockKey size={15} weight="fill" aria-hidden="true" />
              <span>Mode Baca-Saja</span>
            </span>
          )}
        </div>
      </CardHeader>

      <CardBody className="space-y-4">
        {!canEdit ? (
          <div
            role="note"
            className="flex items-start gap-2.5 rounded-lg border border-l-[3px] border-amber-400 border-l-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          >
            <LockKey
              size={18}
              weight="fill"
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-amber-800"
            />
            <div>
              <p className="font-semibold">
                Hanya Owner Sistem yang dapat mengubah status modul global
              </p>
              <p className="mt-0.5 text-xs text-amber-900">
                Daftar di bawah menampilkan status modul aktif saat ini secara
                read-only. Hubungi Owner Sistem bila memerlukan perubahan akses
                modul.
              </p>
            </div>
          </div>
        ) : null}

        <ErrorSummary
          title="Gagal memperbarui modul global"
          errors={errorMessage ? [{ message: errorMessage }] : []}
        />

        {successMessage ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          >
            <CheckCircle
              size={18}
              weight="fill"
              aria-hidden="true"
              className="shrink-0 text-emerald-700"
            />
            <span>{successMessage}</span>
          </div>
        ) : null}

        {/* Daftar 7 Modul Toggleable */}
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {TOGGLEABLE_MODULES.map((mod) => {
            const enabled = draft[mod.key];
            return (
              <li
                key={mod.key}
                className={[
                  "flex items-start justify-between gap-3 rounded-lg border border-l-[3px] p-4 transition-colors",
                  enabled
                    ? "border-slate-200 border-l-teal-700 bg-white"
                    : "border-slate-300 border-l-slate-400 bg-slate-50",
                ].join(" ")}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div
                    className={[
                      "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-md border",
                      enabled
                        ? "border-teal-200 bg-teal-50"
                        : "border-slate-300 bg-slate-100",
                    ].join(" ")}
                  >
                    <ModuleIcon moduleKey={mod.key} enabled={enabled} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {mod.label}
                      </p>
                      {enabled ? (
                        <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-400 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-emerald-800">
                          <CheckCircle
                            size={12}
                            weight="fill"
                            aria-hidden="true"
                          />
                          <span>Aktif</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-sm border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-slate-700">
                          <XCircle
                            size={12}
                            weight="regular"
                            aria-hidden="true"
                          />
                          <span>Nonaktif</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {mod.description}
                    </p>
                    <p className="mt-1.5 font-mono text-[11px] text-slate-500">
                      ID: {mod.key}
                    </p>
                  </div>
                </div>

                {/* Tactile Toggle Switch (min touch target >= 44x44px) */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`Toggle modul ${mod.label}`}
                  disabled={!canEdit || isPending}
                  onClick={() => handleToggle(mod.key)}
                  className={[
                    "inline-flex min-h-11 min-w-12 shrink-0 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700",
                    canEdit && !isPending
                      ? "cursor-pointer"
                      : "cursor-not-allowed opacity-70",
                  ].join(" ")}
                >
                  <span
                    aria-hidden="true"
                    className={[
                      "relative inline-flex h-6 w-11 items-center rounded-sm border transition-colors",
                      enabled
                        ? "border-teal-800 bg-teal-700"
                        : "border-slate-400 bg-slate-200",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "inline-block h-4 w-4 rounded-xs bg-white transition-transform",
                        enabled ? "translate-x-5.5" : "translate-x-0.5",
                      ].join(" ")}
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Informasi Modul Inti (Selalu Aktif) */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="label-micro text-slate-700">
              Modul Inti Sistem (Selalu Aktif & Kebal Penonaktifan)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CORE_MODULES.map((core) => (
                <span
                  key={core.key}
                  className="inline-flex items-center gap-1 rounded-sm border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-800"
                >
                  <LockKey
                    size={12}
                    weight="fill"
                    aria-hidden="true"
                    className="text-teal-700"
                  />
                  <span>{core.label}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {canEdit ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
            {!allEnabled ? (
              <Button
                type="button"
                variant="secondary"
                disabled={isPending}
                onClick={handleEnableAll}
              >
                <ArrowCounterClockwise
                  size={16}
                  weight="regular"
                  aria-hidden="true"
                />
                <span>Aktifkan Semua Modul</span>
              </Button>
            ) : null}

            <Button
              type="button"
              isLoading={isPending}
              loadingText="Menyimpan..."
              disabled={isPending || !hasUnsavedChanges}
              onClick={handleSave}
            >
              <FloppyDisk size={18} weight="regular" aria-hidden="true" />
              <span>Simpan Modul Global</span>
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
