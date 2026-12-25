"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, m } from "motion/react";
import { X } from "@phosphor-icons/react/ssr";
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_BACKDROP_VARIANTS,
  MODAL_PANEL_TRANSITION,
  MODAL_PANEL_VARIANTS,
} from "@/shared/ui/motion-presets";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  footer?: ReactNode;
  children: ReactNode;
  maxWidthClass?: string;
}

function ModalDialog({
  onClose,
  title,
  description,
  footer,
  children,
  maxWidthClass = "max-w-lg",
}: Omit<ModalProps, "open">) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (!dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog.open) {
        dialog.close();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-label={title}
      className="fixed inset-0 m-0 flex h-dvh max-h-none w-screen max-w-none items-center justify-center border-0 bg-transparent p-4 backdrop:bg-transparent"
    >
      <m.div
        aria-hidden="true"
        onClick={onClose}
        variants={MODAL_BACKDROP_VARIANTS}
        initial="initial"
        animate="animate"
        exit="exit"
        transition={MODAL_BACKDROP_TRANSITION}
        className="fixed inset-0 bg-slate-900/60"
      />
      <m.div
        variants={MODAL_PANEL_VARIANTS}
        initial="initial"
        animate="animate"
        exit="exit"
        transition={MODAL_PANEL_TRANSITION}
        className={[
          "relative z-10 w-full rounded-lg border border-slate-200 bg-white p-0 text-slate-900 shadow-sm",
          maxWidthClass,
        ].join(" ")}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-semibold text-slate-900">
              {title}
            </h2>
            {description ? (
              <p className="mt-0.5 text-sm text-slate-600">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <X size={20} weight="regular" aria-hidden="true" />
          </button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto px-4 py-4 sm:px-5">
          {children}
        </div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
            {footer}
          </div>
        ) : null}
      </m.div>
    </dialog>
  );
}

export function Modal({ open, ...rest }: ModalProps) {
  return (
    <AnimatePresence>
      {open ? <ModalDialog key="serak-modal" {...rest} /> : null}
    </AnimatePresence>
  );
}
