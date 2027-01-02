"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowSquareOut,
  BookOpenText,
  CheckCircle,
  Eye,
  MagnifyingGlass,
  Megaphone,
  NotePencil,
  PencilSimple,
  Plus,
  PushPin,
  PushPinSlash,
  UsersThree,
  WarningCircle,
} from "@phosphor-icons/react/ssr";
import { isDemoMode } from "@/shared/lib/demo";
import { formatDateTimeWib, formatDateWib } from "@/shared/lib/format";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import { Button, Drawer, EmptyState, Input } from "@/shared/ui";
import {
  acknowledgeAnnouncementAction,
  archiveAnnouncementAction,
  createAnnouncementAction,
  getAnnouncementReadReceiptsAction,
  togglePinAnnouncementAction,
  updateAnnouncementAction,
} from "@/features/announcements/actions";
import {
  AnnouncementFormModal,
  type AnnouncementFormPayload,
} from "@/features/announcements/components/announcement-form-modal";
import { ReadReceiptsDrawer } from "@/features/announcements/components/read-receipts-modal";
import {
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_CATEGORY_BADGE_CLASSES,
  ANNOUNCEMENT_CATEGORY_LABELS,
  countUnreadRequiredAnnouncements,
  sortAnnouncementsPinnedFirst,
} from "@/features/announcements/helpers";
import type {
  AnnouncementCategory,
  AnnouncementDepartmentOption,
  AnnouncementItem,
  AnnouncementReadStats,
} from "@/features/announcements/types";

type CategoryFilter = "all" | AnnouncementCategory;

function getCardLeftAccent(item: AnnouncementItem): string {
  if (!item.isActive) return "border-l-slate-400";
  if (item.requiresAcknowledgment && !item.hasAcknowledged) {
    return "border-l-amber-600";
  }
  if (item.isPinned) return "border-l-teal-700";
  if (item.category === "sop") return "border-l-sky-600";
  return "border-l-slate-300";
}

function CategoryIcon({ category }: { category: AnnouncementCategory }) {
  const props = {
    size: 14,
    weight: "regular" as const,
    "aria-hidden": true,
    className: "shrink-0",
  };
  switch (category) {
    case "pengumuman":
      return <Megaphone {...props} />;
    case "memo":
      return <NotePencil {...props} />;
    case "sop":
      return <BookOpenText {...props} />;
  }
}

export function AnnouncementsWorkspace({
  actor,
  initialItems,
  departments,
  canManage,
}: {
  actor: ActiveEmployeeSession;
  initialItems: AnnouncementItem[];
  departments: AnnouncementDepartmentOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState<AnnouncementItem[]>(initialItems);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");

  const [selectedItem, setSelectedItem] = useState<AnnouncementItem | null>(
    null,
  );
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AnnouncementItem | null>(null);
  const [isSavingForm, setIsSavingForm] = useState(false);
  const [isAcknowledging, setIsAcknowledging] = useState(false);

  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptStats, setReceiptStats] =
    useState<AnnouncementReadStats | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  const unreadRequiredCount = useMemo(
    () => countUnreadRequiredAnnouncements(items),
    [items],
  );

  const activeItems = useMemo(
    () => items.filter((item) => item.isActive),
    [items],
  );

  const archivedCount = useMemo(
    () => items.filter((item) => !item.isActive).length,
    [items],
  );

  const categoryCounts = useMemo(() => {
    const base = canManage && showArchived ? items : activeItems;
    return {
      all: base.length,
      pengumuman: base.filter((i) => i.category === "pengumuman").length,
      memo: base.filter((i) => i.category === "memo").length,
      sop: base.filter((i) => i.category === "sop").length,
    };
  }, [items, activeItems, canManage, showArchived]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (!showArchived && !item.isActive) return false;
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.content} ${item.targetDepartmentName ?? "seluruh perusahaan"} ${item.createdByName}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
    return sortAnnouncementsPinnedFirst(list);
  }, [items, showArchived, categoryFilter, search]);

  async function handleAcknowledge(item: AnnouncementItem) {
    setErrorBanner(null);
    setFeedbackBanner(null);
    setIsAcknowledging(true);

    try {
      const result = await acknowledgeAnnouncementAction(item.id);
      if (!result.ok) {
        setErrorBanner(result.error);
        return;
      }

      setFeedbackBanner(
        result.message ?? "Terima kasih, konfirmasi baca telah dicatat.",
      );
      const readAt = result.data.readAt;
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? {
                ...row,
                hasAcknowledged: true,
                acknowledgedAt: readAt,
                ...(typeof row.readCount === "number" && !row.hasAcknowledged
                  ? { readCount: row.readCount + 1 }
                  : {}),
              }
            : row,
        ),
      );
      setSelectedItem((prev) =>
        prev && prev.id === item.id
          ? {
              ...prev,
              hasAcknowledged: true,
              acknowledgedAt: readAt,
              ...(typeof prev.readCount === "number" && !prev.hasAcknowledged
                ? { readCount: prev.readCount + 1 }
                : {}),
            }
          : prev,
      );

      if (!isDemoMode()) {
        router.refresh();
      }
    } finally {
      setIsAcknowledging(false);
    }
  }

  async function handleSaveForm(
    payload: AnnouncementFormPayload,
  ): Promise<boolean> {
    setErrorBanner(null);
    setFeedbackBanner(null);
    setIsSavingForm(true);

    try {
      const result = payload.id
        ? await updateAnnouncementAction({
            id: payload.id,
            category: payload.category,
            title: payload.title,
            content: payload.content,
            documentUrl: payload.documentUrl,
            targetDepartmentId: payload.targetDepartmentId,
            isPinned: payload.isPinned,
            requiresAcknowledgment: payload.requiresAcknowledgment,
            expiresAt: payload.expiresAt,
          })
        : await createAnnouncementAction({
            category: payload.category,
            title: payload.title,
            content: payload.content,
            documentUrl: payload.documentUrl,
            targetDepartmentId: payload.targetDepartmentId,
            isPinned: payload.isPinned,
            requiresAcknowledgment: payload.requiresAcknowledgment,
            expiresAt: payload.expiresAt,
          });

      if (!result.ok) {
        setErrorBanner(result.error);
        return false;
      }

      setFeedbackBanner(
        result.message ??
          (payload.id
            ? "Perubahan pengumuman berhasil disimpan."
            : "Pengumuman baru berhasil dipublikasikan."),
      );

      const dept = payload.targetDepartmentId
        ? (departments.find((d) => d.id === payload.targetDepartmentId) ?? null)
        : null;
      const nowIso = new Date().toISOString();

      if (isDemoMode()) {
        if (payload.id) {
          setItems((prev) =>
            sortAnnouncementsPinnedFirst(
              prev.map((row) =>
                row.id === payload.id
                  ? {
                      ...row,
                      category: payload.category,
                      title: payload.title,
                      content: payload.content,
                      documentUrl: payload.documentUrl,
                      targetDepartmentId: payload.targetDepartmentId,
                      targetDepartmentCode: dept?.code ?? null,
                      targetDepartmentName: dept?.name ?? null,
                      isPinned: payload.isPinned,
                      requiresAcknowledgment: payload.requiresAcknowledgment,
                      expiresAt: payload.expiresAt
                        ? `${payload.expiresAt}T23:59:59+07:00`
                        : null,
                      updatedAt: nowIso,
                    }
                  : row,
              ),
            ),
          );
        } else {
          const created: AnnouncementItem = {
            id: result.data.id,
            category: payload.category,
            title: payload.title,
            content: payload.content,
            documentUrl: payload.documentUrl,
            targetDepartmentId: payload.targetDepartmentId,
            targetDepartmentCode: dept?.code ?? null,
            targetDepartmentName: dept?.name ?? null,
            isPinned: payload.isPinned,
            requiresAcknowledgment: payload.requiresAcknowledgment,
            isActive: true,
            publishedAt: nowIso,
            expiresAt: payload.expiresAt
              ? `${payload.expiresAt}T23:59:59+07:00`
              : null,
            createdBy: actor.id,
            createdByName: actor.fullName,
            createdAt: nowIso,
            updatedAt: nowIso,
            hasAcknowledged: false,
            acknowledgedAt: null,
            readCount: 0,
            targetAudienceCount: 13,
          };
          setItems((prev) => sortAnnouncementsPinnedFirst([created, ...prev]));
        }
      } else {
        router.refresh();
      }
      return true;
    } finally {
      setIsSavingForm(false);
    }
  }

  async function handleTogglePin(item: AnnouncementItem) {
    setErrorBanner(null);
    setFeedbackBanner(null);

    const nextPinned = !item.isPinned;
    const result = await togglePinAnnouncementAction({
      id: item.id,
      isPinned: nextPinned,
    });
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }

    setFeedbackBanner(
      result.message ??
        (nextPinned
          ? "Pengumuman disematkan di atas."
          : "Sematan pengumuman dilepas."),
    );
    setItems((prev) =>
      sortAnnouncementsPinnedFirst(
        prev.map((row) =>
          row.id === item.id ? { ...row, isPinned: nextPinned } : row,
        ),
      ),
    );
    setSelectedItem((prev) =>
      prev && prev.id === item.id ? { ...prev, isPinned: nextPinned } : prev,
    );
    if (!isDemoMode()) {
      router.refresh();
    }
  }

  async function handleArchiveToggle(item: AnnouncementItem) {
    setErrorBanner(null);
    setFeedbackBanner(null);

    const nextActive = !item.isActive;
    const result = await archiveAnnouncementAction({
      id: item.id,
      isActive: nextActive,
    });
    if (!result.ok) {
      setErrorBanner(result.error);
      return;
    }

    setFeedbackBanner(
      result.message ??
        (nextActive
          ? "Pengumuman diaktifkan kembali."
          : "Pengumuman berhasil diarsipkan."),
    );
    setItems((prev) =>
      prev.map((row) =>
        row.id === item.id ? { ...row, isActive: nextActive } : row,
      ),
    );
    setSelectedItem((prev) =>
      prev && prev.id === item.id ? { ...prev, isActive: nextActive } : prev,
    );
    if (!isDemoMode()) {
      router.refresh();
    }
  }

  async function handleOpenReceipts(item: AnnouncementItem) {
    setReceiptOpen(true);
    setReceiptLoading(true);
    setReceiptError(null);
    setReceiptStats(null);

    try {
      const result = await getAnnouncementReadReceiptsAction(item.id);
      if (!result.ok) {
        setReceiptError(result.error);
        return;
      }
      setReceiptStats(result.data);
    } finally {
      setReceiptLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <p className="label-micro text-slate-600">
            Tata Kelola Internal & Panduan Kerja
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-slate-900">
            Pengumuman, Memo & Pusat SOP
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Informasi resmi perusahaan, memo kebijakan, dan dokumen SOP terbaru
            beserta konfirmasi baca karyawan.
          </p>
        </div>

        {canManage ? (
          <Button
            onClick={() => {
              setEditingItem(null);
              setIsFormOpen(true);
            }}
          >
            <Plus size={18} weight="regular" aria-hidden="true" />
            <span>Buat Pengumuman / SOP</span>
          </Button>
        ) : null}
      </header>

      {/* Strip Ringkasan */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-l-[3px] border-slate-200 border-l-teal-700 bg-white p-4">
          <p className="label-micro text-slate-600">Dokumen Aktif</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {activeItems.length}
          </p>
        </div>
        <div className="rounded-lg border border-l-[3px] border-slate-200 border-l-amber-600 bg-white p-4">
          <p className="label-micro text-slate-600">
            Wajib Baca Belum Dikonfirmasi
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-800">
            {unreadRequiredCount}
          </p>
        </div>
        <div className="rounded-lg border border-l-[3px] border-slate-200 border-l-sky-600 bg-white p-4">
          <p className="label-micro text-slate-600">Disematkan (Pinned)</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {activeItems.filter((i) => i.isPinned).length}
          </p>
        </div>
      </div>

      {/* Banners */}
      {errorBanner ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-[3px] border-red-300 border-l-red-700 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <div className="flex items-center gap-2">
            <WarningCircle
              size={18}
              weight="regular"
              aria-hidden="true"
              className="shrink-0 text-red-700"
            />
            <span>{errorBanner}</span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setErrorBanner(null)}
          >
            Tutup
          </Button>
        </div>
      ) : null}

      {feedbackBanner ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-[3px] border-emerald-300 border-l-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle
              size={18}
              weight="regular"
              aria-hidden="true"
              className="shrink-0 text-emerald-700"
            />
            <span>{feedbackBanner}</span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setFeedbackBanner(null)}
          >
            Tutup
          </Button>
        </div>
      ) : null}

      {/* Filter Tabs + Search */}
      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Filter kategori pengumuman dan SOP"
            className="flex flex-wrap gap-2"
          >
            {(
              [
                { id: "all", label: "Semua" },
                ...ANNOUNCEMENT_CATEGORIES.map((cat) => ({
                  id: cat,
                  label: ANNOUNCEMENT_CATEGORY_LABELS[cat],
                })),
              ] as const
            ).map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(tab.id)}
                  className={[
                    "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border px-3.5 text-sm font-semibold transition-colors",
                    active
                      ? "border-teal-700 bg-teal-700 text-white"
                      : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
                  ].join(" ")}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-xs tabular-nums opacity-85">
                    ({categoryCounts[tab.id]})
                  </span>
                </button>
              );
            })}
          </div>

          {canManage && archivedCount > 0 ? (
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
              <span>Tampilkan Arsip ({archivedCount})</span>
            </label>
          ) : null}
        </div>

        <div className="relative">
          <label htmlFor="announcements-search" className="sr-only">
            Cari judul, isi, atau divisi pengumuman
          </label>
          <MagnifyingGlass
            size={18}
            weight="regular"
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            id="announcements-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul pengumuman, memo, SOP, atau divisi..."
            className="pl-10"
          />
        </div>
      </div>

      {/* Daftar Kartu */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={<Megaphone size={36} weight="regular" />}
          title="Belum ada pengumuman atau SOP"
          description="Tidak ada dokumen yang cocok dengan kategori atau kata kunci pencarian saat ini."
          action={
            canManage ? (
              <Button
                onClick={() => {
                  setEditingItem(null);
                  setIsFormOpen(true);
                }}
              >
                <Plus size={18} weight="regular" aria-hidden="true" />
                <span>Buat Pengumuman / SOP</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredItems.map((item) => (
            <article
              key={item.id}
              className={`flex flex-col justify-between rounded-lg border border-l-[3px] border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 ${getCardLeftAccent(item)}`}
            >
              <div>
                {/* Meta badges */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${ANNOUNCEMENT_CATEGORY_BADGE_CLASSES[item.category]}`}
                  >
                    <CategoryIcon category={item.category} />
                    <span>{ANNOUNCEMENT_CATEGORY_LABELS[item.category]}</span>
                  </span>

                  {item.isPinned ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-teal-300 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-900">
                      <PushPin size={13} weight="fill" aria-hidden="true" />
                      <span>Disematkan</span>
                    </span>
                  ) : null}

                  {!item.isActive ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      <Archive
                        size={13}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>Arsip</span>
                    </span>
                  ) : null}

                  {item.requiresAcknowledgment ? (
                    item.hasAcknowledged ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                        <CheckCircle
                          size={13}
                          weight="fill"
                          aria-hidden="true"
                        />
                        <span>Sudah Dibaca</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-500 bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                        <WarningCircle
                          size={13}
                          weight="fill"
                          aria-hidden="true"
                        />
                        <span>Wajib Baca</span>
                      </span>
                    )
                  ) : null}
                </div>

                {/* Title & Excerpt */}
                <h2 className="mt-2.5 font-heading text-base font-bold leading-snug text-slate-900">
                  {item.title}
                </h2>
                <p className="mt-1.5 line-clamp-3 whitespace-pre-line text-sm text-slate-700">
                  {item.content}
                </p>

                {/* Metadata line */}
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  <span>
                    Target:{" "}
                    <strong className="text-slate-800">
                      {item.targetDepartmentName
                        ? `${item.targetDepartmentName} (${item.targetDepartmentCode})`
                        : "Seluruh Perusahaan"}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatDateWib(item.publishedAt)}
                  </span>
                </div>

                {canManage &&
                typeof item.readCount === "number" &&
                typeof item.targetAudienceCount === "number" ? (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800">
                    <UsersThree
                      size={14}
                      weight="regular"
                      aria-hidden="true"
                    />
                    <span className="font-mono tabular-nums">
                      {item.readCount} / {item.targetAudienceCount} sudah
                      membaca
                    </span>
                  </p>
                ) : null}
              </div>

              {/* Action row */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedItem(item)}
                  >
                    <Eye size={16} weight="regular" aria-hidden="true" />
                    <span>Baca Detail</span>
                  </Button>

                  {item.isActive &&
                  item.requiresAcknowledgment &&
                  !item.hasAcknowledged ? (
                    <Button
                      size="sm"
                      onClick={() => handleAcknowledge(item)}
                      disabled={isAcknowledging}
                    >
                      <CheckCircle
                        size={16}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>Saya Sudah Membaca</span>
                    </Button>
                  ) : null}
                </div>

                {canManage ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleOpenReceipts(item)}
                      aria-label={`Statistik bukti baca untuk ${item.title}`}
                    >
                      <UsersThree
                        size={16}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>Statistik</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingItem(item);
                        setIsFormOpen(true);
                      }}
                      aria-label={`Edit ${item.title}`}
                    >
                      <PencilSimple
                        size={16}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>Edit</span>
                    </Button>
                  </div>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Drawer Detail Pembaca */}
      <Drawer
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.title ?? "Detail Pengumuman"}
        subtitle={
          selectedItem
            ? `Dipublikasikan ${formatDateTimeWib(selectedItem.publishedAt)} oleh ${selectedItem.createdByName}`
            : undefined
        }
        headerMeta={
          selectedItem ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${ANNOUNCEMENT_CATEGORY_BADGE_CLASSES[selectedItem.category]}`}
              >
                <CategoryIcon category={selectedItem.category} />
                <span>
                  {ANNOUNCEMENT_CATEGORY_LABELS[selectedItem.category]}
                </span>
              </span>
              {selectedItem.isPinned ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-teal-300 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-900">
                  <PushPin size={13} weight="fill" aria-hidden="true" />
                  <span>Disematkan</span>
                </span>
              ) : null}
              {!selectedItem.isActive ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                  <span>Diarsipkan</span>
                </span>
              ) : null}
            </div>
          ) : null
        }
        footer={
          selectedItem ? (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <div className="flex flex-wrap items-center gap-2">
                {canManage ? (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleTogglePin(selectedItem)}
                    >
                      {selectedItem.isPinned ? (
                        <>
                          <PushPinSlash
                            size={16}
                            weight="regular"
                            aria-hidden="true"
                          />
                          <span>Lepas Pin</span>
                        </>
                      ) : (
                        <>
                          <PushPin
                            size={16}
                            weight="regular"
                            aria-hidden="true"
                          />
                          <span>Sematkan</span>
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleArchiveToggle(selectedItem)}
                    >
                      <Archive
                        size={16}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>
                        {selectedItem.isActive ? "Arsipkan" : "Aktifkan Lagi"}
                      </span>
                    </Button>
                  </>
                ) : null}
              </div>

              <Button
                variant="secondary"
                onClick={() => setSelectedItem(null)}
              >
                Tutup
              </Button>
            </div>
          ) : null
        }
      >
        {selectedItem ? (
          <div className="space-y-5">
            {/* Target & Expired Info */}
            <dl className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-2">
              <div>
                <dt className="label-micro text-slate-500">Target Audiens</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {selectedItem.targetDepartmentName
                    ? `${selectedItem.targetDepartmentName} (${selectedItem.targetDepartmentCode})`
                    : "Seluruh Perusahaan"}
                </dd>
              </div>
              <div>
                <dt className="label-micro text-slate-500">Masa Berlaku</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-800">
                  {selectedItem.expiresAt
                    ? `Sampai ${formatDateWib(selectedItem.expiresAt)}`
                    : "Berlaku seterusnya"}
                </dd>
              </div>
            </dl>

            {/* Isi Utama */}
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="whitespace-pre-line text-sm leading-relaxed text-slate-800">
                {selectedItem.content}
              </div>
            </div>

            {/* Link Dokumen Eksternal */}
            {selectedItem.documentUrl ? (
              <div className="rounded-lg border border-teal-200 bg-teal-50/60 p-3.5">
                <p className="label-micro text-teal-900">Dokumen Lampiran</p>
                <a
                  href={selectedItem.documentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-md border border-teal-700 bg-white px-3.5 text-sm font-semibold text-teal-900 transition-colors hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                >
                  <ArrowSquareOut
                    size={18}
                    weight="regular"
                    aria-hidden="true"
                  />
                  <span>Buka Dokumen Eksternal</span>
                </a>
              </div>
            ) : null}

            {/* Konfirmasi Baca */}
            {selectedItem.isActive ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                {selectedItem.hasAcknowledged ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 rounded-md border border-emerald-400 bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-900">
                      <CheckCircle
                        size={16}
                        weight="fill"
                        aria-hidden="true"
                      />
                      <span>Anda Sudah Membaca</span>
                    </span>
                    <span className="font-mono text-xs tabular-nums text-slate-600">
                      {formatDateTimeWib(selectedItem.acknowledgedAt)}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-700">
                      {selectedItem.requiresAcknowledgment
                        ? "Dokumen ini wajib dikonfirmasi baca oleh seluruh karyawan terkait."
                        : "Tandai sebagai sudah dibaca untuk mencatat bukti baca Anda."}
                    </p>
                    <Button
                      onClick={() => handleAcknowledge(selectedItem)}
                      isLoading={isAcknowledging}
                      loadingText="Mencatat..."
                    >
                      <CheckCircle
                        size={18}
                        weight="regular"
                        aria-hidden="true"
                      />
                      <span>Saya Sudah Membaca</span>
                    </Button>
                  </div>
                )}
              </div>
            ) : null}

            {/* Statistik Baca khusus HR/Admin */}
            {canManage ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
                <div>
                  <p className="label-micro text-slate-500">
                    Statistik Read Receipt
                  </p>
                  <p className="mt-1 font-mono text-base font-bold tabular-nums text-teal-700">
                    {selectedItem.readCount ?? 0} /{" "}
                    {selectedItem.targetAudienceCount ?? 0} sudah membaca
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleOpenReceipts(selectedItem)}
                >
                  <UsersThree
                    size={16}
                    weight="regular"
                    aria-hidden="true"
                  />
                  <span>Lihat Daftar Pembaca</span>
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Drawer>

      {/* Modal Buat/Edit khusus HR/GA & Admin */}
      {canManage ? (
        <AnnouncementFormModal
          open={isFormOpen}
          onClose={() => {
            setIsFormOpen(false);
            setEditingItem(null);
          }}
          editingItem={editingItem}
          departments={departments}
          isSubmitting={isSavingForm}
          onSubmit={handleSaveForm}
        />
      ) : null}

      {/* Drawer Statistik Read Receipt khusus HR/GA & Admin */}
      {canManage ? (
        <ReadReceiptsDrawer
          open={receiptOpen}
          onClose={() => setReceiptOpen(false)}
          stats={receiptStats}
          isLoading={receiptLoading}
          error={receiptError}
        />
      ) : null}
    </div>
  );
}
