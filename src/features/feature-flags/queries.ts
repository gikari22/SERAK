import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { systemSettings } from "@/db/schema";
import { SYSTEM_SETTING_KEYS } from "@/shared/constants/defaults";
import { getDemoEnabledModules, isDemoMode } from "@/shared/lib/demo";
import {
  normalizeEnabledModules,
  type EnabledModulesMap,
} from "@/features/feature-flags/helpers";

export async function getEnabledModules(): Promise<EnabledModulesMap> {
  if (isDemoMode()) {
    return getDemoEnabledModules();
  }

  const [row] = await getDb()
    .select({ valueJson: systemSettings.valueJson })
    .from(systemSettings)
    .where(eq(systemSettings.key, SYSTEM_SETTING_KEYS.ENABLED_MODULES))
    .limit(1);

  return normalizeEnabledModules(row?.valueJson);
}
