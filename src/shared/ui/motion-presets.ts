import type { Transition, Variants } from "motion/react";

export const EASE_ARCHITECTURAL = [0.22, 1, 0.36, 1] as const;
export const EASE_EXIT = [0.4, 0, 1, 1] as const;

/**
 * Seluruh durasi micro-motion dijaga ketat di rentang 140–200ms (zero bouncy).
 */
export const MOTION_DURATION = {
  fast: 0.14,
  normal: 0.16,
  medium: 0.18,
  slow: 0.2,
} as const;

export const NAV_INDICATOR_TRANSITION: Transition = {
  type: "tween",
  duration: MOTION_DURATION.medium,
  ease: EASE_ARCHITECTURAL,
};

export const PAGE_TRANSITION_VARIANTS: Variants = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0 },
};

export const PAGE_TRANSITION: Transition = {
  type: "tween",
  duration: MOTION_DURATION.normal,
  ease: EASE_ARCHITECTURAL,
};

export const BUTTON_TAP_SCALE = { scale: 0.985 } as const;

export const BUTTON_TAP_TRANSITION: Transition = {
  type: "tween",
  duration: MOTION_DURATION.fast,
  ease: EASE_ARCHITECTURAL,
};

export const MODAL_BACKDROP_VARIANTS: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};

export const MODAL_BACKDROP_TRANSITION: Transition = {
  type: "tween",
  duration: 0.15,
  ease: "linear",
};

export const MODAL_PANEL_VARIANTS: Variants = {
  initial: { opacity: 0, scale: 0.98, y: 6 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.985, y: 4 },
};

export const MODAL_PANEL_TRANSITION: Transition = {
  type: "tween",
  duration: MOTION_DURATION.medium,
  ease: EASE_ARCHITECTURAL,
};

export const DRAWER_PANEL_VARIANTS: Variants = {
  initial: { opacity: 0, x: 24 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 20 },
};

export const DRAWER_PANEL_TRANSITION: Transition = {
  type: "tween",
  duration: MOTION_DURATION.medium,
  ease: EASE_ARCHITECTURAL,
};

export const POPOVER_VARIANTS: Variants = {
  initial: { opacity: 0, scale: 0.98, y: -4 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.98, y: -4 },
};

export const POPOVER_TRANSITION: Transition = {
  type: "tween",
  duration: 0.15,
  ease: EASE_ARCHITECTURAL,
};

export const ERROR_SUMMARY_VARIANTS: Variants = {
  initial: { opacity: 0, y: -4 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
};

export const ERROR_SUMMARY_TRANSITION: Transition = {
  type: "tween",
  duration: MOTION_DURATION.normal,
  ease: EASE_ARCHITECTURAL,
};
