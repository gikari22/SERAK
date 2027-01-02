"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  ChatCircleText,
  CheckCircle,
  ClockCounterClockwise,
  Key,
  LockKey,
  PaperPlaneRight,
  Plus,
  WarningCircle,
  WarningOctagon,
  XCircle,
} from "@phosphor-icons/react/ssr";
import type { UserRole } from "@/shared/constants/roles";
import { isDemoMode } from "@/shared/lib/demo";
import { Button, FormField, Textarea } from "@/shared/ui";
import { useEnabledModules } from "@/features/feature-flags/context";
import {
  addRecordNoteAction,
  getRecordChatterAction,
} from "@/features/chatter/actions";
import type {
  ChatterEntityType,
  ChatterNoteTimelineItem,
  ChatterTimelineItem,
} from "@/features/chatter/types";

export interface RecordChatterProps {
  entityType: ChatterEntityType;
  entityId: string;
  actorRole: UserRole;
  title?: string;
  className?: string;
  enabled?: boolean;
}

const MAX_NOTE_LENGTH = 2000;

/**
 * Menyimpan catatan simulasi selama sesi browser aktif ketika DEMO_MODE=true,
 * sehingga catatan optimistik tetap terlihat saat panel dibuka ulang tanpa DB.
 */
const demoSessionNotesCache = new Map<string, ChatterNoteTimelineItem[]>();

function getCacheKey(entityType: ChatterEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

function mergeWithDemoSessionNotes(
  serverItems: ChatterTimelineItem[],
  entityType: ChatterEntityType,
  entityId: string,
  canSeeInternal: boolean,
): ChatterTimelineItem[] {
  if (!isDemoMode()) {
    return serverItems;
  }
  const cached =
    demoSessionNotesCache.get(getCacheKey(entityType, entityId)) ?? [];
  if (cached.length === 0) {
    return serverItems;
  }
  const existingIds = new Set(serverItems.map((item) => item.id));
  const extras = cached.filter(
    (note) =>
      !existingIds.has(note.id) && (canSeeInternal || !note.isInternal),
  );
  if (extras.length === 0) {
    return serverItems;
  }
  return [...serverItems, ...extras].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

function AuditActionIcon({ action }: { action: string }) {
  const upper = action.toUpperCase();
  if (upper.includes("CREATE") || upper.includes("SUBMIT")) {
    return <Plus size={14} weight="regular" aria-hidden="true" />;
  }
  if (
    upper.includes("APPROVE") ||
    upper.includes("RETURN") ||
    upper.includes("UNFREEZE") ||
    upper.includes("REHIRE")
  ) {
    return <CheckCircle size={14} weight="regular" aria-hidden="true" />;
  }
  if (upper.includes("REJECT") || upper.includes("CANCEL")) {
    return <XCircle size={14} weight="regular" aria-hidden="true" />;
  }
  if (
    upper.includes("ESCALAT") ||
    upper.includes("FREEZE") ||
    upper.includes("OFFBOARD")
  ) {
    return <WarningOctagon size={14} weight="regular" aria-hidden="true" />;
  }
  if (upper.includes("PASSWORD")) {
    return <Key size={14} weight="regular" aria-hidden="true" />;
  }
  if (upper.includes("COMMENT")) {
    return <ChatCircleText size={14} weight="regular" aria-hidden="true" />;
  }
  return <ArrowsClockwise size={14} weight="regular" aria-hidden="true" />;
}

export function RecordChatter(props: RecordChatterProps) {
  const enabledModules = useEnabledModules();
  if (props.enabled === false || !enabledModules.chatter) {
    return null;
  }
  return <RecordChatterInner {...props} />;
}

function RecordChatterInner({
  entityType,
  entityId,
  actorRole,
  title = "Activity Log & Chatter",
  className = "",
}: RecordChatterProps) {
  const canUseInternal = actorRole === "hr_ga" || actorRole === "admin";

  const [items, setItems] = useState<ChatterTimelineItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [body, setBody] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadTimeline = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    const res = await getRecordChatterAction({ entityType, entityId });
    if (!res.ok) {
      setLoadError(res.error);
      setItems([]);
      setIsLoading(false);
      return;
    }

    const visibleServerItems = res.data.filter(
      (item) =>
        item.kind === "audit" || canUseInternal || !item.isInternal,
    );
    setItems(
      mergeWithDemoSessionNotes(
        visibleServerItems,
        entityType,
        entityId,
        canUseInternal,
      ),
    );
    setIsLoading(false);
  }, [entityType, entityId, canUseInternal]);

  useEffect(() => {
    let cancelled = false;
    setBody("");
    setIsInternal(false);
    setFieldError(null);
    setSubmitError(null);
    setFeedbackMessage(null);
    setIsLoading(true);
    setLoadError(null);

    getRecordChatterAction({ entityType, entityId })
      .then((res) => {
        if (cancelled) return;
        if (!res.ok) {
          setLoadError(res.error);
          setItems([]);
          setIsLoading(false);
          return;
        }
        const visibleServerItems = res.data.filter(
          (item) =>
            item.kind === "audit" || canUseInternal || !item.isInternal,
        );
        setItems(
          mergeWithDemoSessionNotes(
            visibleServerItems,
            entityType,
            entityId,
            canUseInternal,
          ),
        );
        setIsLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError("Gagal memuat timeline aktivitas. Silakan coba lagi.");
        setItems([]);
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [entityType, entityId, canUseInternal]);

  async function handleSubmitNote(event: FormEvent) {
    event.preventDefault();
    setFieldError(null);
    setSubmitError(null);
    setFeedbackMessage(null);

    const trimmed = body.trim();
    if (trimmed.length < 1) {
      setFieldError("Isi catatan wajib diisi sebelum dikirim.");
      return;
    }
    if (trimmed.length > MAX_NOTE_LENGTH) {
      setFieldError(
        `Isi catatan melebihi batas maksimal ${MAX_NOTE_LENGTH} karakter.`,
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await addRecordNoteAction({
        entityType,
        entityId,
        body: trimmed,
        isInternal: canUseInternal ? isInternal : false,
      });

      if (!res.ok) {
        setSubmitError(res.error);
        return;
      }

      if (isDemoMode()) {
        const key = getCacheKey(entityType, entityId);
        const prevCached = demoSessionNotesCache.get(key) ?? [];
        demoSessionNotesCache.set(key, [...prevCached, res.data]);
      }

      setItems((prev) => [...prev, res.data]);
      setBody("");
      setIsInternal(false);
      if (res.message) {
        setFeedbackMessage(res.message);
      }
    } catch {
      setSubmitError("Terjadi kendala jaringan saat menyimpan catatan.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputId = `chatter-note-${entityType}-${entityId}`;

  return (
    <section
      aria-label={title}
      className={["min-w-0 w-full space-y-4", className]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <ClockCounterClockwise
            size={20}
            weight="regular"
            aria-hidden="true"
            className="shrink-0 text-teal-700"
          />
          <h3 className="font-heading text-base font-semibold text-slate-900">
            {title}
          </h3>
          {!isLoading && !loadError ? (
            <span className="rounded-sm border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-slate-700">
              {items.length}
            </span>
          ) : null}
        </div>

        {!isLoading ? (
          <button
            type="button"
            onClick={loadTimeline}
            aria-label="Muat ulang timeline aktivitas"
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-teal-50 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <ArrowCounterClockwise
              size={15}
              weight="regular"
              aria-hidden="true"
            />
            <span>Segarkan</span>
          </button>
        ) : null}
      </div>

      {/* Error Banner (Load) */}
      {loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-[3px] border-red-300 border-l-red-700 bg-red-50 px-3.5 py-3 text-sm text-red-900"
        >
          <div className="flex min-w-0 items-start gap-2">
            <WarningCircle
              size={18}
              weight="regular"
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-red-700"
            />
            <span className="break-words">{loadError}</span>
          </div>
          <Button size="sm" variant="secondary" onClick={loadTimeline}>
            Muat Ulang
          </Button>
        </div>
      ) : null}

      {/* Timeline Body */}
      {isLoading ? (
        <div
          role="status"
          aria-busy="true"
          aria-label="Memuat log aktivitas dan catatan"
          className="space-y-3"
        >
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex items-start gap-3 animate-pulse">
              <div className="h-7 w-7 shrink-0 rounded-md border border-slate-200 bg-slate-200" />
              <div className="min-w-0 flex-1 space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                <div className="h-3.5 w-2/5 rounded-xs bg-slate-200" />
                <div className="h-3 w-4/5 rounded-xs bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : !loadError && items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-4 py-8 text-center">
          <ClockCounterClockwise
            size={36}
            weight="regular"
            aria-hidden="true"
            className="mb-2 text-slate-400"
          />
          <p className="font-heading text-sm font-semibold text-slate-900">
            Belum ada log aktivitas atau catatan
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-600">
            Tambahkan catatan operasional di bawah untuk mencatat koordinasi
            pada record ini.
          </p>
        </div>
      ) : !loadError ? (
        <ol className="relative space-y-3 before:absolute before:top-3 before:bottom-3 before:left-3.5 before:w-px before:bg-slate-300">
          {items.map((item) => {
            if (item.kind === "audit") {
              return (
                <li
                  key={item.id}
                  className="relative flex min-w-0 items-start gap-3"
                >
                  <span
                    aria-hidden="true"
                    className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-teal-700"
                  >
                    <AuditActionIcon action={item.action} />
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <p className="break-words text-xs leading-relaxed text-slate-700">
                      <span className="font-semibold text-slate-900">
                        {item.actorName}
                      </span>{" "}
                      <span className="text-slate-500">
                        ({item.actorRoleLabel})
                      </span>{" "}
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>{" "}
                      <span className="font-medium text-slate-800">
                        {item.actionLabel}
                      </span>
                    </p>
                    {item.detailText ? (
                      <p className="mt-0.5 break-words text-xs text-slate-600">
                        {item.detailText}
                      </p>
                    ) : null}
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                      {item.createdAtWib}
                    </p>
                  </div>
                </li>
              );
            }

            if (item.isInternal) {
              if (!canUseInternal) {
                return null;
              }
              return (
                <li
                  key={item.id}
                  className="relative flex min-w-0 items-start gap-3"
                >
                  <span
                    aria-hidden="true"
                    className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-amber-500 bg-amber-100 text-amber-900"
                  >
                    <LockKey size={14} weight="regular" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 rounded-lg border border-l-[3px] border-amber-300 border-l-amber-600 bg-amber-50/70 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900">
                          {item.actorName}
                        </span>
                        {item.actorNik ? (
                          <span className="font-mono text-[11px] tabular-nums text-slate-600">
                            ({item.actorNik})
                          </span>
                        ) : null}
                        <span className="inline-flex items-center rounded-sm border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-slate-700">
                          {item.actorRoleLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-sm border border-amber-500 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-amber-900">
                          <LockKey
                            size={12}
                            weight="regular"
                            aria-hidden="true"
                          />
                          <span>Internal HR/GA</span>
                        </span>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-amber-900/80">
                        {item.createdAtWib}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-900">
                      {item.body}
                    </p>
                  </div>
                </li>
              );
            }

            return (
              <li
                key={item.id}
                className="relative flex min-w-0 items-start gap-3"
              >
                <span
                  aria-hidden="true"
                  className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-teal-700 bg-teal-700 text-white"
                >
                  <ChatCircleText
                    size={14}
                    weight="regular"
                    aria-hidden="true"
                  />
                </span>
                <div className="min-w-0 flex-1 rounded-lg border border-l-[3px] border-slate-200 border-l-teal-700 bg-white p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-900">
                        {item.actorName}
                      </span>
                      {item.actorNik ? (
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          ({item.actorNik})
                        </span>
                      ) : null}
                      <span className="inline-flex items-center rounded-sm border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-teal-800">
                        {item.actorRoleLabel}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      {item.createdAtWib}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-800">
                    {item.body}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}

      {/* Feedback Banner (Optimistic / Demo Simulation) */}
      {feedbackMessage ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-l-[3px] border-emerald-300 border-l-emerald-700 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"
        >
          <div className="flex min-w-0 items-center gap-2">
            <CheckCircle
              size={16}
              weight="regular"
              aria-hidden="true"
              className="shrink-0 text-emerald-700"
            />
            <span className="break-words">{feedbackMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="min-h-8 cursor-pointer rounded-sm px-2 font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            Tutup
          </button>
        </div>
      ) : null}

      {/* Submit Error Banner */}
      {submitError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-l-[3px] border-red-300 border-l-red-700 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
        >
          <div className="flex min-w-0 items-center gap-2">
            <WarningCircle
              size={16}
              weight="regular"
              aria-hidden="true"
              className="shrink-0 text-red-700"
            />
            <span className="break-words">{submitError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="min-h-8 cursor-pointer rounded-sm px-2 font-semibold text-red-900 hover:bg-red-100"
          >
            Tutup
          </button>
        </div>
      ) : null}

      {/* Note Composer Form */}
      {!loadError ? (
        <form
          onSubmit={handleSubmitNote}
          noValidate
          className={[
            "space-y-3 rounded-lg border p-3.5 transition-colors sm:p-4",
            canUseInternal && isInternal
              ? "border-amber-400 bg-amber-50/50"
              : "border-slate-200 bg-slate-50",
          ].join(" ")}
        >
          <FormField
            id={inputId}
            label={
              canUseInternal && isInternal
                ? "Tulis Catatan Internal HR/GA"
                : "Tulis Catatan Baru"
            }
            error={fieldError ?? undefined}
          >
            <Textarea
              id={inputId}
              rows={3}
              maxLength={MAX_NOTE_LENGTH}
              value={body}
              hasError={Boolean(fieldError)}
              disabled={isSubmitting}
              onChange={(event) => {
                setBody(event.target.value);
                if (fieldError) setFieldError(null);
              }}
              placeholder={
                canUseInternal && isInternal
                  ? "Catatan rahasia khusus tim HR/GA & Admin IT..."
                  : "Tambahkan catatan koordinasi, tindak lanjut, atau keterangan tambahan..."
              }
            />
          </FormField>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              {canUseInternal ? (
                <label
                  className={[
                    "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors select-none",
                    isInternal
                      ? "border-amber-500 bg-amber-100 text-amber-900"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
                  ].join(" ")}
                >
                  <input
                    type="checkbox"
                    checked={isInternal}
                    disabled={isSubmitting}
                    onChange={(event) => setIsInternal(event.target.checked)}
                    className="h-4 w-4 accent-amber-700"
                  />
                  <LockKey size={14} weight="regular" aria-hidden="true" />
                  <span>Internal HR/GA</span>
                </label>
              ) : null}

              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                {body.trim().length} / {MAX_NOTE_LENGTH}
              </span>
            </div>

            <Button
              type="submit"
              size="sm"
              isLoading={isSubmitting}
              loadingText="Menyimpan..."
            >
              <PaperPlaneRight size={16} weight="regular" aria-hidden="true" />
              <span>Kirim Catatan</span>
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
