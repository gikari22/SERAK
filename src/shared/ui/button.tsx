"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { m } from "motion/react";
import {
  BUTTON_TAP_SCALE,
  BUTTON_TAP_TRANSITION,
} from "@/shared/ui/motion-presets";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "accent"
  | "danger"
  | "ghost";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  loadingText?: string;
  fullWidth?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-teal-700 text-white border border-teal-700 hover:bg-teal-800 active:bg-teal-600 focus-visible:ring-teal-700",
  secondary:
    "bg-white text-slate-900 border border-slate-400 hover:bg-teal-50 active:bg-teal-100 focus-visible:ring-teal-700",
  accent:
    "bg-orange-600 text-white border border-orange-600 hover:bg-orange-700 active:bg-orange-800 focus-visible:ring-orange-600",
  danger:
    "bg-red-600 text-white border border-red-600 hover:bg-red-700 active:bg-red-800 focus-visible:ring-red-600",
  ghost:
    "bg-transparent text-slate-700 border border-transparent hover:bg-slate-100 active:bg-slate-200 focus-visible:ring-teal-700",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-11 px-3.5 text-sm",
  md: "min-h-12 px-4 text-base",
};

export function Button({
  variant = "primary",
  size = "md",
  isLoading = false,
  loadingText,
  fullWidth = false,
  disabled,
  className = "",
  type = "button",
  children,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || isLoading;
  const {
    onAnimationStart: _onAnimationStart,
    onDrag: _onDrag,
    onDragStart: _onDragStart,
    onDragEnd: _onDragEnd,
    ...motionSafeProps
  } = props;

  return (
    <m.button
      type={type}
      disabled={isDisabled}
      whileTap={isDisabled ? undefined : BUTTON_TAP_SCALE}
      transition={BUTTON_TAP_TRANSITION}
      className={[
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md font-semibold transition-colors duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
        "disabled:cursor-not-allowed disabled:opacity-60",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? "w-full" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...motionSafeProps}
    >
      {isLoading ? (
        <>
          <svg
            aria-hidden="true"
            className="h-4 w-4 animate-spin"
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            />
          </svg>
          <span>{loadingText ?? "Memproses..."}</span>
        </>
      ) : (
        children
      )}
    </m.button>
  );
}
