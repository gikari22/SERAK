"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, m } from "motion/react";
import {
  ArrowCircleUpRight,
  Bell,
  ChatCircleText,
  Check,
  CheckCircle,
  Checks,
  Clock,
  Ticket,
  Warning,
  WarningOctagon,
  X,
  XCircle,
} from "@phosphor-icons/react/ssr";
import { formatDateTimeWib } from "@/shared/lib/format";
import {
  POPOVER_TRANSITION,
  POPOVER_VARIANTS,
} from "@/shared/ui/motion-presets";
import { MOCK_NOTIFICATIONS } from "@/features/notifications/mock-data";
import type {
  NotificationRecord,
  NotificationType,
} from "@/features/notifications/types";

export type NotificationFilter = "all" | "unread";

export function useNotificationsCenter(serverUnreadCount: number) {
  const [items, setItems] = useState<NotificationRecord[]>(() =>
    MOCK_NOTIFICATIONS.map((item) => ({ ...item })),
  );
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>("all");

  // Saat backend sudah terhubung, serverUnreadCount akan menggantikan nilai mock.
  const unreadCount =
    serverUnreadCount >= 0
      ? items.filter((item) => !item.isRead).length
      : 0;

  function markAsRead(id: string) {
    // TODO: connect to Server Action
    setItems((prev) =>
      prev.map((item) =>
        item.id === id && !item.isRead
          ? { ...item, isRead: true, readAt: new Date().toISOString() }
          : item,
      ),
    );
  }

  function markAllAsRead() {
    // TODO: connect to Server Action
    const nowIso = new Date().toISOString();
    setItems((prev) =>
      prev.map((item) =>
        item.isRead ? item : { ...item, isRead: true, readAt: nowIso },
      ),
    );
  }

  return {
    items,
    unreadCount,
    isOpen,
    setIsOpen,
    filter,
    setFilter,
    markAsRead,
    markAllAsRead,
  };
}

function getNotificationIcon(type: NotificationType): ReactNode {
  const iconProps = {
    size: 18,
    weight: "regular" as const,
    "aria-hidden": true,
    className: "shrink-0",
  };
  switch (type) {
    case "lead_warning":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-amber-400 bg-amber-100 text-amber-800">
          <Warning {...iconProps} />
        </span>
      );
    case "escalated_to_hr":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-orange-400 bg-orange-100 text-orange-800">
          <ArrowCircleUpRight {...iconProps} />
        </span>
      );
    case "loan_overdue":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-red-400 bg-red-100 text-red-800">
          <WarningOctagon {...iconProps} />
        </span>
      );
    case "ticket_reply":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-teal-300 bg-teal-50 text-teal-700">
          <ChatCircleText {...iconProps} />
        </span>
      );
    case "ticket_assigned":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-sky-300 bg-sky-100 text-sky-800">
          <Ticket {...iconProps} />
        </span>
      );
    case "request_approved":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-emerald-300 bg-emerald-100 text-emerald-800">
          <CheckCircle {...iconProps} />
        </span>
      );
    case "request_rejected":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-red-300 bg-red-100 text-red-800">
          <XCircle {...iconProps} />
        </span>
      );
    default:
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-slate-100 text-slate-700">
          <Clock {...iconProps} />
        </span>
      );
  }
}

export interface NotificationBellButtonProps {
  unreadCount: number;
  isOpen: boolean;
  onToggle: () => void;
}

export function NotificationBellButton({
  unreadCount,
  isOpen,
  onToggle,
}: NotificationBellButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={`Notifikasi in-app, ${unreadCount} belum dibaca`}
      aria-expanded={isOpen}
      aria-haspopup="dialog"
      className={[
        "relative inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md border transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-1",
        isOpen
          ? "border-teal-700 bg-teal-50 text-teal-700"
          : "border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900",
      ].join(" ")}
    >
      <Bell
        size={22}
        weight={isOpen ? "fill" : "regular"}
        aria-hidden="true"
      />
      {unreadCount > 0 ? (
        <span
          aria-hidden="true"
          className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-600 px-1 font-mono text-[10px] font-bold leading-none tabular-nums text-white ring-2 ring-white"
        >
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      ) : null}
    </button>
  );
}

export interface NotificationPanelProps {
  isOpen: boolean;
  onClose: () => void;
  items: readonly NotificationRecord[];
  unreadCount: number;
  filter: NotificationFilter;
  onFilterChange: (next: NotificationFilter) => void;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
}

export function NotificationPanel({
  isOpen,
  onClose,
  items,
  unreadCount,
  filter,
  onFilterChange,
  onMarkAsRead,
  onMarkAllAsRead,
}: NotificationPanelProps) {
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const visibleItems =
    filter === "unread" ? items.filter((item) => !item.isRead) : items;

  return (
    <AnimatePresence>
      {isOpen ? (
        <div key="notification-panel-layer">
          <div
            aria-hidden="true"
            onClick={onClose}
            className="fixed inset-0 z-40 bg-slate-900/20 lg:bg-transparent"
          />
          <m.div
            role="dialog"
            aria-label="Panel notifikasi in-app"
            variants={POPOVER_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={POPOVER_TRANSITION}
            className="fixed inset-x-3 top-16 z-50 flex max-h-[80vh] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm lg:inset-x-auto lg:right-8 lg:top-[68px] lg:w-[27rem]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="font-heading text-base font-bold text-slate-900">
                  Notifikasi In-App
                </h2>
                <span className="inline-flex items-center rounded-sm border border-orange-300 bg-orange-50 px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-orange-800">
                  {unreadCount} baru
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onMarkAllAsRead}
                  disabled={unreadCount === 0}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Checks size={16} weight="regular" aria-hidden="true" />
                  <span className="hidden sm:inline">Tandai semua dibaca</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup panel notifikasi"
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                >
                  <X size={18} weight="regular" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2">
              <button
                type="button"
                onClick={() => onFilterChange("all")}
                className={[
                  "inline-flex min-h-11 cursor-pointer items-center rounded-md border px-3 text-xs font-semibold transition-colors",
                  filter === "all"
                    ? "border-teal-700 bg-teal-700 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
                ].join(" ")}
              >
                Semua ({items.length})
              </button>
              <button
                type="button"
                onClick={() => onFilterChange("unread")}
                className={[
                  "inline-flex min-h-11 cursor-pointer items-center rounded-md border px-3 text-xs font-semibold transition-colors",
                  filter === "unread"
                    ? "border-teal-700 bg-teal-700 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
                ].join(" ")}
              >
                Belum Dibaca ({unreadCount})
              </button>
            </div>

            {/* List */}
            <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-200">
              {visibleItems.length === 0 ? (
                <div className="px-6 py-10 text-center">
                  <Bell
                    size={32}
                    weight="regular"
                    aria-hidden="true"
                    className="mx-auto text-slate-400"
                  />
                  <p className="mt-2 font-heading text-sm font-semibold text-slate-900">
                    Tidak ada notifikasi belum dibaca
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Semua peringatan approval, aset, dan tiket sudah ditinjau.
                  </p>
                </div>
              ) : (
                visibleItems.map((item) => (
                  <article
                    key={item.id}
                    className={[
                      "border-l-[3px] px-4 py-3.5 transition-colors",
                      item.isRead
                        ? "border-l-transparent bg-white"
                        : "border-l-orange-600 bg-orange-50/40",
                    ].join(" ")}
                  >
                    <div className="flex items-start gap-3">
                      {getNotificationIcon(item.type)}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold leading-snug text-slate-900">
                            {item.title}
                          </h3>
                          {!item.isRead ? (
                            <span
                              aria-label="Belum dibaca"
                              className="mt-1 h-2 w-2 shrink-0 rounded-full bg-orange-600"
                            />
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {item.message}
                        </p>
                        <p className="mt-1.5 font-mono text-[11px] tabular-nums text-slate-500">
                          {formatDateTimeWib(item.createdAt)}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {item.targetUrl ? (
                            <Link
                              href={item.targetUrl}
                              onClick={() => {
                                if (!item.isRead) {
                                  onMarkAsRead(item.id);
                                }
                                onClose();
                              }}
                              className="inline-flex min-h-11 items-center rounded-md border border-slate-400 bg-white px-3 text-xs font-semibold text-slate-900 transition-colors hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                            >
                              Buka Halaman
                            </Link>
                          ) : null}
                          {!item.isRead ? (
                            <button
                              type="button"
                              onClick={() => onMarkAsRead(item.id)}
                              className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md border border-transparent px-2.5 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                            >
                              <Check
                                size={14}
                                weight="regular"
                                aria-hidden="true"
                              />
                              <span>Tandai dibaca</span>
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
          </m.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
