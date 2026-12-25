"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { domMax, LazyMotion, m, MotionConfig } from "motion/react";
import {
  PAGE_TRANSITION,
  PAGE_TRANSITION_VARIANTS,
} from "@/shared/ui/motion-presets";

export interface MotionProviderProps {
  children: ReactNode;
}

export function MotionProvider({ children }: MotionProviderProps) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

export interface PageTransitionProps {
  children: ReactNode;
  routeKey?: string;
}

export function PageTransition({ children, routeKey }: PageTransitionProps) {
  const pathname = usePathname();

  return (
    <m.div
      key={routeKey ?? pathname}
      initial="initial"
      animate="animate"
      variants={PAGE_TRANSITION_VARIANTS}
      transition={PAGE_TRANSITION}
    >
      {children}
    </m.div>
  );
}
