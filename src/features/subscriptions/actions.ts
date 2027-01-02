"use server";

import { revalidatePath } from "next/cache";
import {
  DEMO_EMPLOYEES,
  DEMO_SIMULATED_ACTION_MESSAGE,
  DEMO_SOFTWARE_SUBSCRIPTIONS,
  DEMO_SUBSCRIPTION_SEATS,
  isDemoMode,
} from "@/shared/lib/demo";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { requireModuleEnabled } from "@/features/feature-flags/guard";
import {
  assignSubscriptionSeatSchema,
  createSubscriptionSchema,
  revokeEmployeeSubscriptionSeatsSchema,
  revokeSubscriptionSeatSchema,
  updateSubscriptionSchema,
} from "@/features/subscriptions/schemas";
import {
  assertSeatAssignmentAllowed,
  assertSubscriptionManager,
  assignSubscriptionSeat,
  createSubscription,
  revokeEmployeeSubscriptionSeats,
  revokeSubscriptionSeat,
  updateSubscription,
} from "@/features/subscriptions/service";

export type SubscriptionActionResult =
  | { ok: true; message: string; revokedCount?: number }
  | { ok: false; error: string };

function toErrorResult(err: unknown): SubscriptionActionResult {
  if (err instanceof ValidationError || err instanceof ForbiddenError) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: "Terjadi kesalahan sistem, coba lagi." };
}

export async function createSubscriptionAction(
  input: unknown,
): Promise<SubscriptionActionResult> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("assets");
    if (isDemoMode()) {
      assertSubscriptionManager(actor);
      const parsed = createSubscriptionSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data langganan SaaS tidak valid",
        );
      }
      return { ok: true, message: DEMO_SIMULATED_ACTION_MESSAGE };
    }

    const created = await createSubscription(actor, input);
    revalidatePath("/assets");
    return {
      ok: true,
      message: `Langganan SaaS "${created.name}" berhasil ditambahkan.`,
    };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function updateSubscriptionAction(
  input: unknown,
): Promise<SubscriptionActionResult> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("assets");
    if (isDemoMode()) {
      assertSubscriptionManager(actor);
      const parsed = updateSubscriptionSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ??
            "Data pembaruan langganan SaaS tidak valid",
        );
      }
      const activeSeatsCount = DEMO_SUBSCRIPTION_SEATS.filter(
        (s) => s.subscriptionId === parsed.data.id && s.status === "active",
      ).length;
      if (parsed.data.totalSeats < activeSeatsCount) {
        throw new ValidationError(
          `Total seat (${parsed.data.totalSeats}) tidak boleh lebih kecil dari seat aktif saat ini (${activeSeatsCount})`,
        );
      }
      return { ok: true, message: DEMO_SIMULATED_ACTION_MESSAGE };
    }

    const updated = await updateSubscription(actor, input);
    revalidatePath("/assets");
    return {
      ok: true,
      message: `Langganan SaaS "${updated.name}" berhasil diperbarui.`,
    };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function assignSubscriptionSeatAction(
  input: unknown,
): Promise<SubscriptionActionResult> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("assets");
    if (isDemoMode()) {
      assertSubscriptionManager(actor);
      const parsed = assignSubscriptionSeatSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data penugasan seat tidak valid",
        );
      }
      const sub = DEMO_SOFTWARE_SUBSCRIPTIONS.find(
        (s) => s.id === parsed.data.subscriptionId,
      );
      if (sub) {
        const activeSeats = DEMO_SUBSCRIPTION_SEATS.filter(
          (s) => s.subscriptionId === sub.id && s.status === "active",
        );
        assertSeatAssignmentAllowed({
          subscriptionStatus: sub.status,
          totalSeats: sub.totalSeats,
          activeSeatsCount: activeSeats.length,
          employeeAlreadyHasActiveSeat: activeSeats.some(
            (s) => s.employeeId === parsed.data.employeeId,
          ),
        });
      }
      const emp = DEMO_EMPLOYEES.find((e) => e.id === parsed.data.employeeId);
      if (emp && emp.status !== "active") {
        throw new ValidationError(
          "Karyawan penerima seat harus berstatus aktif",
        );
      }
      return { ok: true, message: DEMO_SIMULATED_ACTION_MESSAGE };
    }

    await assignSubscriptionSeat(actor, input);
    revalidatePath("/assets");
    revalidatePath("/hr/employees");
    return {
      ok: true,
      message: "Seat lisensi SaaS berhasil diberikan kepada karyawan.",
    };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function revokeSubscriptionSeatAction(
  input: unknown,
): Promise<SubscriptionActionResult> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("assets");
    if (isDemoMode()) {
      assertSubscriptionManager(actor);
      const parsed = revokeSubscriptionSeatSchema.safeParse(input);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.issues[0]?.message ?? "Data pencabutan seat tidak valid",
        );
      }
      return { ok: true, message: DEMO_SIMULATED_ACTION_MESSAGE };
    }

    await revokeSubscriptionSeat(actor, input);
    revalidatePath("/assets");
    revalidatePath("/hr/employees");
    return {
      ok: true,
      message: "Seat lisensi SaaS berhasil dicabut.",
    };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function revokeEmployeeSubscriptionSeatsAction(
  employeeId: string,
  notes?: string | null,
): Promise<SubscriptionActionResult> {
  try {
    const actor = await requireActiveEmployee();
    await requireModuleEnabled("assets");
    assertSubscriptionManager(actor);

    const parsed = revokeEmployeeSubscriptionSeatsSchema.safeParse({
      employeeId,
      notes: notes ?? null,
    });
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ??
          "Data pencabutan seat karyawan tidak valid",
      );
    }

    if (isDemoMode()) {
      const activeCount = DEMO_SUBSCRIPTION_SEATS.filter(
        (s) => s.employeeId === employeeId && s.status === "active",
      ).length;
      return {
        ok: true,
        message: `${DEMO_SIMULATED_ACTION_MESSAGE} (${activeCount} seat SaaS dicabut).`,
        revokedCount: activeCount,
      };
    }

    const result = await revokeEmployeeSubscriptionSeats(actor, parsed.data);
    revalidatePath("/assets");
    revalidatePath("/hr/employees");
    revalidatePath(`/hr/employees/${employeeId}`);
    return {
      ok: true,
      message:
        result.revokedCount > 0
          ? `${result.revokedCount} seat SaaS aktif karyawan berhasil dicabut.`
          : "Tidak ada seat SaaS aktif yang perlu dicabut.",
      revokedCount: result.revokedCount,
    };
  } catch (err) {
    return toErrorResult(err);
  }
}
