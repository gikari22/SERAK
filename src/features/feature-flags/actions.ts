"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { systemSettings } from "@/db/schema";
import { SYSTEM_SETTING_KEYS } from "@/shared/constants/defaults";
import { logAudit, type AuditLogInput } from "@/shared/lib/audit";
import {
  DEMO_SIMULATED_ACTION_MESSAGE,
  isDemoMode,
  setDemoEnabledModules,
} from "@/shared/lib/demo";
import { ValidationError } from "@/shared/lib/errors";
import {
  assertStrictSystemOwner,
  requireActiveEmployee,
  type ActiveEmployeeSession,
} from "@/shared/lib/rbac";
import {
  computeEnabledModulesDiff,
  normalizeEnabledModules,
  type EnabledModulesMap,
} from "@/features/feature-flags/helpers";
import { getEnabledModules } from "@/features/feature-flags/queries";

const updateEnabledModulesInputSchema = z.record(z.string(), z.unknown());

export interface UpdateEnabledModulesDeps {
  resolveActor?: () => Promise<ActiveEmployeeSession>;
  loadCurrent?: () => Promise<EnabledModulesMap>;
  saveNext?: (next: EnabledModulesMap, actorId: string) => Promise<void>;
  writeAudit?: (entry: AuditLogInput) => Promise<void>;
  revalidate?: () => void;
}

export interface UpdateEnabledModulesResult {
  ok: true;
  message: string;
  enabledModules: EnabledModulesMap;
  changedModules: Record<string, { from: boolean; to: boolean }>;
}

export async function updateEnabledModulesAction(
  input: unknown,
  deps?: UpdateEnabledModulesDeps,
): Promise<UpdateEnabledModulesResult> {
  const actor = deps?.resolveActor
    ? await deps.resolveActor()
    : await requireActiveEmployee();

  // WAJIB: hanya System Owner (role === "admin" && isSystemOwner === true)
  assertStrictSystemOwner(actor);

  const parsedObject = updateEnabledModulesInputSchema.safeParse(input);
  if (!parsedObject.success) {
    throw new ValidationError("Format konfigurasi modul global tidak valid.");
  }

  const nextModules = normalizeEnabledModules(parsedObject.data);

  if (isDemoMode() && !deps?.saveNext) {
    const beforeModules = deps?.loadCurrent
      ? await deps.loadCurrent()
      : await getEnabledModules();
    const savedDemo = setDemoEnabledModules(nextModules);
    const changedModules = computeEnabledModulesDiff(beforeModules, savedDemo);

    if (deps?.writeAudit) {
      await deps.writeAudit({
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "SETTING_ENABLED_MODULES_UPDATE",
        entityType: "system_settings",
        entityId: SYSTEM_SETTING_KEYS.ENABLED_MODULES,
        beforeData: { ...beforeModules },
        afterData: {
          ...savedDemo,
          changedModules,
        },
      });
    }

    if (deps?.revalidate) {
      deps.revalidate();
    } else {
      revalidatePath("/", "layout");
      revalidatePath("/dashboard");
      revalidatePath("/admin/settings");
    }

    return {
      ok: true,
      message: `${DEMO_SIMULATED_ACTION_MESSAGE} Status modul global diperbarui di sesi sandbox.`,
      enabledModules: savedDemo,
      changedModules,
    };
  }

  const beforeModules = deps?.loadCurrent
    ? await deps.loadCurrent()
    : await getEnabledModules();
  const changedModules = computeEnabledModulesDiff(beforeModules, nextModules);

  if (deps?.saveNext) {
    await deps.saveNext(nextModules, actor.id);
    if (deps.writeAudit) {
      await deps.writeAudit({
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "SETTING_ENABLED_MODULES_UPDATE",
        entityType: "system_settings",
        entityId: SYSTEM_SETTING_KEYS.ENABLED_MODULES,
        beforeData: { ...beforeModules },
        afterData: {
          ...nextModules,
          changedModules,
        },
      });
    }
  } else {
    const db = getDb();
    await db.transaction(async (tx) => {
      await tx
        .insert(systemSettings)
        .values({
          key: SYSTEM_SETTING_KEYS.ENABLED_MODULES,
          valueJson: nextModules,
          description:
            "Konfigurasi modul fitur global SERAK (Owner-only feature flags).",
          updatedBy: actor.id,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: {
            valueJson: nextModules,
            updatedBy: actor.id,
            updatedAt: new Date(),
          },
        });

      await logAudit(
        {
          actorEmployeeId: actor.id,
          actorRole: actor.role,
          action: "SETTING_ENABLED_MODULES_UPDATE",
          entityType: "system_settings",
          entityId: SYSTEM_SETTING_KEYS.ENABLED_MODULES,
          beforeData: { ...beforeModules },
          afterData: {
            ...nextModules,
            changedModules,
          },
        },
        tx,
      );
    });
  }

  if (deps?.revalidate) {
    deps.revalidate();
  } else {
    revalidatePath("/", "layout");
    revalidatePath("/dashboard");
    revalidatePath("/admin/settings");
    revalidatePath("/requests");
    revalidatePath("/approvals");
    revalidatePath("/assets");
    revalidatePath("/tickets");
    revalidatePath("/announcements");
  }

  return {
    ok: true,
    message: "Konfigurasi modul global berhasil disimpan.",
    enabledModules: nextModules,
    changedModules,
  };
}
