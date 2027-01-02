import { redirect } from "next/navigation";
import { ForbiddenError } from "@/shared/lib/errors";
import {
  isCoreModuleKey,
  isModuleEnabled,
  MODULE_DISABLED_ERROR_MESSAGE,
  type AppModuleKey,
  type EnabledModulesMap,
} from "@/features/feature-flags/helpers";
import { getEnabledModules } from "@/features/feature-flags/queries";

export interface FeatureFlagGuardDeps {
  loadEnabledModules?: () => Promise<EnabledModulesMap>;
  onRedirect?: (url: string) => never;
}

export async function requireModuleEnabled(
  moduleKey: AppModuleKey,
  deps?: FeatureFlagGuardDeps,
): Promise<void> {
  if (isCoreModuleKey(moduleKey)) {
    return;
  }

  const load = deps?.loadEnabledModules ?? getEnabledModules;
  const enabledModules = await load();

  if (!isModuleEnabled(enabledModules, moduleKey)) {
    throw new ForbiddenError("MODULE_DISABLED", MODULE_DISABLED_ERROR_MESSAGE);
  }
}

export async function enforcePageModuleEnabled(
  moduleKey: AppModuleKey,
  deps?: FeatureFlagGuardDeps,
): Promise<void> {
  if (isCoreModuleKey(moduleKey)) {
    return;
  }

  const load = deps?.loadEnabledModules ?? getEnabledModules;
  const performRedirect = deps?.onRedirect ?? redirect;
  const enabledModules = await load();

  if (!isModuleEnabled(enabledModules, moduleKey)) {
    performRedirect(`/dashboard?module_disabled=${encodeURIComponent(moduleKey)}`);
  }
}
