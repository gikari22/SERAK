"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  DEFAULT_ENABLED_MODULES,
  normalizeEnabledModules,
  type EnabledModulesMap,
} from "@/features/feature-flags/helpers";

const EnabledModulesContext = createContext<EnabledModulesMap>({
  ...DEFAULT_ENABLED_MODULES,
});

export function EnabledModulesProvider({
  value,
  children,
}: {
  value?: Partial<EnabledModulesMap> | null;
  children: ReactNode;
}) {
  const normalized = normalizeEnabledModules(value);
  return (
    <EnabledModulesContext.Provider value={normalized}>
      {children}
    </EnabledModulesContext.Provider>
  );
}

export function useEnabledModules(): EnabledModulesMap {
  return useContext(EnabledModulesContext);
}
