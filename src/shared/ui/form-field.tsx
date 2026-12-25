"use client";

import {
  useEffect,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { AnimatePresence, m } from "motion/react";
import { WarningCircle } from "@phosphor-icons/react/ssr";
import {
  ERROR_SUMMARY_TRANSITION,
  ERROR_SUMMARY_VARIANTS,
} from "@/shared/ui/motion-presets";

const CONTROL_BASE_CLASS =
  "w-full rounded-md border bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:border-teal-700 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export function Input({
  hasError = false,
  className = "",
  ...props
}: InputProps) {
  return (
    <input
      className={[
        CONTROL_BASE_CLASS,
        "min-h-12",
        hasError ? "border-red-600 focus-visible:ring-red-600" : "border-slate-400",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-invalid={hasError || props["aria-invalid"]}
      {...props}
    />
  );
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export function Select({
  hasError = false,
  className = "",
  children,
  ...props
}: SelectProps) {
  return (
    <select
      className={[
        CONTROL_BASE_CLASS,
        "min-h-12",
        hasError ? "border-red-600 focus-visible:ring-red-600" : "border-slate-400",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-invalid={hasError || props["aria-invalid"]}
      {...props}
    >
      {children}
    </select>
  );
}

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export function Textarea({
  hasError = false,
  className = "",
  rows = 3,
  ...props
}: TextareaProps) {
  return (
    <textarea
      rows={rows}
      className={[
        CONTROL_BASE_CLASS,
        "py-2.5",
        hasError ? "border-red-600 focus-visible:ring-red-600" : "border-slate-400",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-invalid={hasError || props["aria-invalid"]}
      {...props}
    />
  );
}

export interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function FormField({
  id,
  label,
  required = false,
  hint,
  error,
  children,
}: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-slate-800"
      >
        {label}
        {required ? (
          <span className="ml-1 text-red-600" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="text-[13px] leading-snug text-slate-600">
          {hint}
        </p>
      ) : null}
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          className="flex items-start gap-1.5 text-sm font-medium text-red-700"
        >
          <WarningCircle
            size={16}
            weight="regular"
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

export interface ErrorSummaryItem {
  fieldId?: string;
  message: string;
}

export interface ErrorSummaryProps {
  title?: string;
  errors: ReadonlyArray<ErrorSummaryItem>;
}

export function ErrorSummary({
  title = "Mohon periksa kembali isian berikut",
  errors,
}: ErrorSummaryProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const signature = errors.map((e) => `${e.fieldId ?? ""}:${e.message}`).join("|");

  useEffect(() => {
    if (errors.length > 0) {
      containerRef.current?.focus();
    }
  }, [errors.length, signature]);

  return (
    <AnimatePresence>
      {errors.length > 0 ? (
        <m.div
          key="error-summary"
          ref={containerRef}
          role="alert"
          tabIndex={-1}
          aria-labelledby="error-summary-heading"
          variants={ERROR_SUMMARY_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={ERROR_SUMMARY_TRANSITION}
          className="rounded-lg border border-l-[3px] border-red-300 border-l-red-600 bg-red-50 p-4 text-red-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
        >
          <div className="flex items-center gap-2">
            <WarningCircle
              size={20}
              weight="regular"
              aria-hidden="true"
              className="shrink-0 text-red-700"
            />
            <h2
              id="error-summary-heading"
              className="font-heading text-sm font-semibold text-red-900"
            >
              {title}
            </h2>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-sm text-red-800">
            {errors.map((err, index) => (
              <li key={`${err.fieldId ?? "general"}-${index}`}>
                {err.fieldId ? (
                  <a
                    href={`#${err.fieldId}`}
                    className="font-medium underline underline-offset-2 hover:text-red-950"
                  >
                    {err.message}
                  </a>
                ) : (
                  err.message
                )}
              </li>
            ))}
          </ul>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
