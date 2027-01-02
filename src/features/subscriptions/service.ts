import { and, count, eq } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db";
import {
  departments,
  employees,
  softwareSubscriptions,
  subscriptionSeats,
} from "@/db/schema";
import { logAudit } from "@/shared/lib/audit";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import {
  assignSubscriptionSeatSchema,
  createSubscriptionSchema,
  revokeEmployeeSubscriptionSeatsSchema,
  revokeSubscriptionSeatSchema,
  updateSubscriptionSchema,
} from "@/features/subscriptions/schemas";
import type { SubscriptionStatus } from "@/features/subscriptions/types";

export {
  getSubscriptionRenewalStatus,
  normalizeMonthlyCostIdr,
  toWibIsoDate,
} from "@/features/subscriptions/helpers";

export function assertSubscriptionManager(actor: ActiveEmployeeSession): void {
  if (actor.role !== "admin" && actor.role !== "hr_ga") {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Hanya Admin IT atau HR/GA yang dapat mengelola langganan & seat SaaS",
    );
  }
}

/**
 * Validasi kapasitas seat dan pencegahan duplicate active seat per karyawan.
 */
export function assertSeatAssignmentAllowed(params: {
  subscriptionStatus: SubscriptionStatus;
  totalSeats: number;
  activeSeatsCount: number;
  employeeAlreadyHasActiveSeat: boolean;
}): void {
  if (params.subscriptionStatus !== "active") {
    throw new ValidationError(
      "Seat baru hanya dapat diberikan pada langganan berstatus aktif",
    );
  }
  if (params.employeeAlreadyHasActiveSeat) {
    throw new ValidationError(
      "Karyawan ini sudah memiliki seat aktif pada langganan tersebut",
    );
  }
  if (params.activeSeatsCount >= params.totalSeats) {
    throw new ValidationError(
      `Kapasitas seat penuh (${params.activeSeatsCount}/${params.totalSeats}). Tambah kuota seat atau cabut seat lama terlebih dahulu`,
    );
  }
}

export async function createSubscription(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  assertSubscriptionManager(actor);
  const parsed = createSubscriptionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data langganan SaaS tidak valid",
    );
  }

  const data = parsed.data;
  const db = getDb();

  return db.transaction(async (tx) => {
    const [dept] = await tx
      .select({ id: departments.id, isActive: departments.isActive })
      .from(departments)
      .where(eq(departments.id, data.ownerDepartmentId))
      .limit(1);

    if (!dept || !dept.isActive) {
      throw new ValidationError("Divisi pemilik tidak ditemukan atau nonaktif");
    }

    if (data.picEmployeeId) {
      const [pic] = await tx
        .select({ id: employees.id, status: employees.status })
        .from(employees)
        .where(eq(employees.id, data.picEmployeeId))
        .limit(1);
      if (!pic || pic.status !== "active") {
        throw new ValidationError("PIC langganan harus karyawan berstatus aktif");
      }
    }

    const [created] = await tx
      .insert(softwareSubscriptions)
      .values({
        name: data.name,
        vendor: data.vendor,
        category: data.category,
        billingCycle: data.billingCycle,
        costPerCycle: data.costPerCycle,
        currency: data.currency,
        totalSeats: data.totalSeats,
        renewalDate: data.renewalDate,
        ownerDepartmentId: data.ownerDepartmentId,
        picEmployeeId: data.picEmployeeId ?? null,
        status: data.status,
        notes: data.notes ?? null,
      })
      .returning();

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "SUBSCRIPTION_CREATE",
        entityType: "software_subscriptions",
        entityId: created.id,
        afterData: {
          name: created.name,
          vendor: created.vendor,
          billingCycle: created.billingCycle,
          costPerCycle: created.costPerCycle,
          totalSeats: created.totalSeats,
          renewalDate: created.renewalDate,
          ownerDepartmentId: created.ownerDepartmentId,
          status: created.status,
        },
      },
      tx,
    );

    return created;
  });
}

export async function updateSubscription(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  assertSubscriptionManager(actor);
  const parsed = updateSubscriptionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ??
        "Data pembaruan langganan SaaS tidak valid",
    );
  }

  const data = parsed.data;
  const db = getDb();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(softwareSubscriptions)
      .where(eq(softwareSubscriptions.id, data.id))
      .for("update")
      .limit(1);

    if (!existing) {
      throw new ValidationError("Langganan SaaS tidak ditemukan");
    }

    const [activeSeatsRow] = await tx
      .select({ total: count() })
      .from(subscriptionSeats)
      .where(
        and(
          eq(subscriptionSeats.subscriptionId, existing.id),
          eq(subscriptionSeats.status, "active"),
        ),
      );

    const activeSeatsCount = Number(activeSeatsRow?.total ?? 0);
    if (data.totalSeats < activeSeatsCount) {
      throw new ValidationError(
        `Total seat (${data.totalSeats}) tidak boleh lebih kecil dari seat aktif saat ini (${activeSeatsCount})`,
      );
    }

    const [dept] = await tx
      .select({ id: departments.id, isActive: departments.isActive })
      .from(departments)
      .where(eq(departments.id, data.ownerDepartmentId))
      .limit(1);

    if (!dept || !dept.isActive) {
      throw new ValidationError("Divisi pemilik tidak ditemukan atau nonaktif");
    }

    if (data.picEmployeeId) {
      const [pic] = await tx
        .select({ id: employees.id, status: employees.status })
        .from(employees)
        .where(eq(employees.id, data.picEmployeeId))
        .limit(1);
      if (!pic || pic.status !== "active") {
        throw new ValidationError("PIC langganan harus karyawan berstatus aktif");
      }
    }

    const [updated] = await tx
      .update(softwareSubscriptions)
      .set({
        name: data.name,
        vendor: data.vendor,
        category: data.category,
        billingCycle: data.billingCycle,
        costPerCycle: data.costPerCycle,
        currency: data.currency,
        totalSeats: data.totalSeats,
        renewalDate: data.renewalDate,
        ownerDepartmentId: data.ownerDepartmentId,
        picEmployeeId: data.picEmployeeId ?? null,
        status: data.status,
        notes: data.notes ?? null,
        updatedAt: new Date(),
      })
      .where(eq(softwareSubscriptions.id, existing.id))
      .returning();

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "SUBSCRIPTION_UPDATE",
        entityType: "software_subscriptions",
        entityId: updated.id,
        beforeData: {
          name: existing.name,
          costPerCycle: existing.costPerCycle,
          totalSeats: existing.totalSeats,
          renewalDate: existing.renewalDate,
          status: existing.status,
        },
        afterData: {
          name: updated.name,
          costPerCycle: updated.costPerCycle,
          totalSeats: updated.totalSeats,
          renewalDate: updated.renewalDate,
          status: updated.status,
        },
      },
      tx,
    );

    return updated;
  });
}

export async function assignSubscriptionSeat(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  assertSubscriptionManager(actor);
  const parsed = assignSubscriptionSeatSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data penugasan seat tidak valid",
    );
  }

  const data = parsed.data;
  const db = getDb();

  return db.transaction(async (tx) => {
    const [subscription] = await tx
      .select()
      .from(softwareSubscriptions)
      .where(eq(softwareSubscriptions.id, data.subscriptionId))
      .for("update")
      .limit(1);

    if (!subscription) {
      throw new ValidationError("Langganan SaaS tidak ditemukan");
    }

    const [employee] = await tx
      .select({
        id: employees.id,
        fullName: employees.fullName,
        email: employees.email,
        status: employees.status,
      })
      .from(employees)
      .where(eq(employees.id, data.employeeId))
      .limit(1);

    if (!employee || employee.status !== "active") {
      throw new ValidationError("Karyawan penerima seat harus berstatus aktif");
    }

    const [activeSeatsRow, existingSeatRow] = await Promise.all([
      tx
        .select({ total: count() })
        .from(subscriptionSeats)
        .where(
          and(
            eq(subscriptionSeats.subscriptionId, subscription.id),
            eq(subscriptionSeats.status, "active"),
          ),
        ),
      tx
        .select({ id: subscriptionSeats.id })
        .from(subscriptionSeats)
        .where(
          and(
            eq(subscriptionSeats.subscriptionId, subscription.id),
            eq(subscriptionSeats.employeeId, employee.id),
            eq(subscriptionSeats.status, "active"),
          ),
        )
        .limit(1),
    ]);

    assertSeatAssignmentAllowed({
      subscriptionStatus: subscription.status,
      totalSeats: subscription.totalSeats,
      activeSeatsCount: Number(activeSeatsRow[0]?.total ?? 0),
      employeeAlreadyHasActiveSeat: Boolean(existingSeatRow[0]),
    });

    const [createdSeat] = await tx
      .insert(subscriptionSeats)
      .values({
        subscriptionId: subscription.id,
        employeeId: employee.id,
        accountEmail: data.accountEmail ?? employee.email ?? null,
        status: "active",
        notes: data.notes ?? null,
      })
      .returning();

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "SUBSCRIPTION_SEAT_ASSIGN",
        entityType: "subscription_seats",
        entityId: createdSeat.id,
        afterData: {
          subscriptionId: subscription.id,
          subscriptionName: subscription.name,
          employeeId: employee.id,
          employeeName: employee.fullName,
          accountEmail: createdSeat.accountEmail,
        },
      },
      tx,
    );

    return createdSeat;
  });
}

export async function revokeSubscriptionSeat(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  assertSubscriptionManager(actor);
  const parsed = revokeSubscriptionSeatSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data pencabutan seat tidak valid",
    );
  }

  const data = parsed.data;
  const db = getDb();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(subscriptionSeats)
      .where(eq(subscriptionSeats.id, data.seatId))
      .for("update")
      .limit(1);

    if (!existing) {
      throw new ValidationError("Seat langganan tidak ditemukan");
    }

    if (existing.status === "revoked") {
      throw new ValidationError("Seat ini sudah dicabut sebelumnya");
    }

    const now = new Date();
    const mergedNotes = data.notes
      ? existing.notes
        ? `${existing.notes} | Dicabut: ${data.notes}`
        : `Dicabut: ${data.notes}`
      : existing.notes;

    const [revoked] = await tx
      .update(subscriptionSeats)
      .set({
        status: "revoked",
        revokedAt: now,
        revokedBy: actor.id,
        notes: mergedNotes,
      })
      .where(eq(subscriptionSeats.id, existing.id))
      .returning();

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "SUBSCRIPTION_SEAT_REVOKE",
        entityType: "subscription_seats",
        entityId: revoked.id,
        beforeData: { status: "active" },
        afterData: {
          subscriptionId: existing.subscriptionId,
          employeeId: existing.employeeId,
          status: "revoked",
          revokedAt: now.toISOString(),
          revokedBy: actor.id,
          notes: data.notes ?? null,
        },
      },
      tx,
    );

    return revoked;
  });
}

export async function revokeEmployeeSubscriptionSeatsInTx(
  tx: DbOrTx,
  actor: ActiveEmployeeSession,
  employeeId: string,
  notes?: string | null,
): Promise<{ revokedCount: number; revokedSeatIds: string[] }> {
  assertSubscriptionManager(actor);
  const now = new Date();

  const revokedRows = await tx
    .update(subscriptionSeats)
    .set({
      status: "revoked",
      revokedAt: now,
      revokedBy: actor.id,
      ...(notes ? { notes } : {}),
    })
    .where(
      and(
        eq(subscriptionSeats.employeeId, employeeId),
        eq(subscriptionSeats.status, "active"),
      ),
    )
    .returning({
      id: subscriptionSeats.id,
      subscriptionId: subscriptionSeats.subscriptionId,
      accountEmail: subscriptionSeats.accountEmail,
    });

  if (revokedRows.length > 0) {
    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "SUBSCRIPTION_SEAT_REVOKE_OFFBOARDING",
        entityType: "employees",
        entityId: employeeId,
        afterData: {
          revokedCount: revokedRows.length,
          revokedSeatIds: revokedRows.map((r) => r.id),
          subscriptionIds: revokedRows.map((r) => r.subscriptionId),
          revokedAt: now.toISOString(),
          revokedBy: actor.id,
          notes: notes ?? null,
        },
      },
      tx,
    );
  }

  return {
    revokedCount: revokedRows.length,
    revokedSeatIds: revokedRows.map((r) => r.id),
  };
}

export async function revokeEmployeeSubscriptionSeats(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  assertSubscriptionManager(actor);
  const parsed = revokeEmployeeSubscriptionSeatsSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data pencabutan seat karyawan tidak valid",
    );
  }

  const db = getDb();
  return db.transaction((tx) =>
    revokeEmployeeSubscriptionSeatsInTx(
      tx,
      actor,
      parsed.data.employeeId,
      parsed.data.notes ?? "Dicabut melalui Resign Clearance HR/GA",
    ),
  );
}
