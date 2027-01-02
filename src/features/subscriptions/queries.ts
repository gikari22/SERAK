import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import {
  departments,
  employees,
  softwareSubscriptions,
  subscriptionSeats,
} from "@/db/schema";
import {
  getDemoSubscriptionsWorkspace,
  isDemoMode,
} from "@/shared/lib/demo";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import {
  getSubscriptionRenewalStatus,
  normalizeMonthlyCostIdr,
} from "@/features/subscriptions/helpers";
import type {
  DepartmentTeamSeatItem,
  MySubscriptionSeatItem,
  SoftwareSubscriptionRecord,
  SubscriptionSeatRecord,
  SubscriptionsWorkspaceBundle,
  SubscriptionWorkspaceSummary,
} from "@/features/subscriptions/types";

export function computeSubscriptionsSummary(
  subscriptions: readonly SoftwareSubscriptionRecord[],
): SubscriptionWorkspaceSummary {
  const activeSubs = subscriptions.filter((s) => s.status === "active");
  return {
    activeSubscriptionsCount: activeSubs.length,
    usedSeatsCount: activeSubs.reduce((sum, s) => sum + s.activeSeatsCount, 0),
    totalSeatsCount: activeSubs.reduce((sum, s) => sum + s.totalSeats, 0),
    estimatedMonthlyCostIdr: activeSubs.reduce(
      (sum, s) => sum + s.monthlyCostEstimate,
      0,
    ),
    dueSoonCount: activeSubs.filter((s) => s.renewalStatus.isDueSoon).length,
    overdueCount: activeSubs.filter((s) => s.renewalStatus.isOverdue).length,
  };
}

/**
 * Query utama tab "Lisensi & SaaS" dengan RBAC & anti-IDOR ketat:
 * - `admin` & `hr_ga`: seluruh langganan + seluruh seat + KPI biaya.
 * - `lead`: read-only langganan milik divisinya + daftar seat aktif tim divisinya.
 * - `employee`: HANYA seat SaaS aktif milik dirinya sendiri (tanpa biaya/seat orang lain).
 */
export async function getSubscriptionsWorkspace(
  actor: ActiveEmployeeSession,
  now: Date = new Date(),
): Promise<SubscriptionsWorkspaceBundle> {
  if (isDemoMode()) {
    return getDemoSubscriptionsWorkspace(actor, now);
  }

  const db = getDb();

  // 1. Role `employee`: strictly self-only active seats, ZERO company cost/seat leak
  if (actor.role === "employee") {
    const ownSeatRows = await db
      .select({
        seatId: subscriptionSeats.id,
        subscriptionId: softwareSubscriptions.id,
        subscriptionName: softwareSubscriptions.name,
        vendor: softwareSubscriptions.vendor,
        category: softwareSubscriptions.category,
        subscriptionStatus: softwareSubscriptions.status,
        accountEmail: subscriptionSeats.accountEmail,
        assignedAt: subscriptionSeats.assignedAt,
        notes: subscriptionSeats.notes,
      })
      .from(subscriptionSeats)
      .innerJoin(
        softwareSubscriptions,
        eq(subscriptionSeats.subscriptionId, softwareSubscriptions.id),
      )
      .where(
        and(
          eq(subscriptionSeats.employeeId, actor.id),
          eq(subscriptionSeats.status, "active"),
        ),
      )
      .orderBy(asc(softwareSubscriptions.name));

    const mySeats: MySubscriptionSeatItem[] = ownSeatRows.map((row) => ({
      seatId: row.seatId,
      subscriptionId: row.subscriptionId,
      subscriptionName: row.subscriptionName,
      vendor: row.vendor,
      category: row.category,
      subscriptionStatus: row.subscriptionStatus,
      accountEmail: row.accountEmail ?? null,
      assignedAt: row.assignedAt.toISOString(),
      notes: row.notes ?? null,
    }));

    return {
      accessMode: "self",
      subscriptions: [],
      mySeats,
      departmentTeamSeats: [],
      summary: null,
    };
  }

  const picEmployee = alias(employees, "subscription_pic");
  const revokedByEmployee = alias(employees, "seat_revoked_by");
  const isManager = actor.role === "admin" || actor.role === "hr_ga";

  const subQuery = db
    .select({
      id: softwareSubscriptions.id,
      name: softwareSubscriptions.name,
      vendor: softwareSubscriptions.vendor,
      category: softwareSubscriptions.category,
      billingCycle: softwareSubscriptions.billingCycle,
      costPerCycle: softwareSubscriptions.costPerCycle,
      currency: softwareSubscriptions.currency,
      totalSeats: softwareSubscriptions.totalSeats,
      renewalDate: softwareSubscriptions.renewalDate,
      ownerDepartmentId: softwareSubscriptions.ownerDepartmentId,
      ownerDepartmentCode: departments.code,
      ownerDepartmentName: departments.name,
      picEmployeeId: softwareSubscriptions.picEmployeeId,
      picEmployeeName: picEmployee.fullName,
      status: softwareSubscriptions.status,
      notes: softwareSubscriptions.notes,
      createdAt: softwareSubscriptions.createdAt,
      updatedAt: softwareSubscriptions.updatedAt,
    })
    .from(softwareSubscriptions)
    .innerJoin(
      departments,
      eq(softwareSubscriptions.ownerDepartmentId, departments.id),
    )
    .leftJoin(
      picEmployee,
      eq(softwareSubscriptions.picEmployeeId, picEmployee.id),
    );

  const subRows = isManager
    ? await subQuery.orderBy(
        asc(softwareSubscriptions.status),
        asc(softwareSubscriptions.renewalDate),
        asc(softwareSubscriptions.name),
      )
    : await subQuery
        .where(eq(softwareSubscriptions.ownerDepartmentId, actor.departmentId))
        .orderBy(
          asc(softwareSubscriptions.status),
          asc(softwareSubscriptions.renewalDate),
          asc(softwareSubscriptions.name),
        );

  const subIds = subRows.map((s) => s.id);
  const seatsBySubId = new Map<string, SubscriptionSeatRecord[]>();

  if (subIds.length > 0) {
    const seatRows = await db
      .select({
        id: subscriptionSeats.id,
        subscriptionId: subscriptionSeats.subscriptionId,
        employeeId: subscriptionSeats.employeeId,
        employeeNik: employees.nik,
        employeeName: employees.fullName,
        employeeDepartmentCode: departments.code,
        employeeDepartmentName: departments.name,
        accountEmail: subscriptionSeats.accountEmail,
        status: subscriptionSeats.status,
        assignedAt: subscriptionSeats.assignedAt,
        revokedAt: subscriptionSeats.revokedAt,
        revokedByName: revokedByEmployee.fullName,
        notes: subscriptionSeats.notes,
      })
      .from(subscriptionSeats)
      .innerJoin(employees, eq(subscriptionSeats.employeeId, employees.id))
      .innerJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(
        revokedByEmployee,
        eq(subscriptionSeats.revokedBy, revokedByEmployee.id),
      )
      .where(
        isManager
          ? inArray(subscriptionSeats.subscriptionId, subIds)
          : and(
              inArray(subscriptionSeats.subscriptionId, subIds),
              eq(subscriptionSeats.status, "active"),
            ),
      )
      .orderBy(
        asc(subscriptionSeats.status),
        desc(subscriptionSeats.assignedAt),
      );

    for (const row of seatRows) {
      const list = seatsBySubId.get(row.subscriptionId) ?? [];
      list.push({
        id: row.id,
        subscriptionId: row.subscriptionId,
        employeeId: row.employeeId,
        employeeNik: row.employeeNik,
        employeeName: row.employeeName,
        employeeDepartmentCode: row.employeeDepartmentCode,
        employeeDepartmentName: row.employeeDepartmentName,
        accountEmail: row.accountEmail ?? null,
        status: row.status,
        assignedAt: row.assignedAt.toISOString(),
        revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
        revokedByName: row.revokedByName ?? null,
        notes: row.notes ?? null,
      });
      seatsBySubId.set(row.subscriptionId, list);
    }
  }

  const subscriptions: SoftwareSubscriptionRecord[] = subRows.map((row) => {
    const seats = seatsBySubId.get(row.id) ?? [];
    const activeSeatsCount = seats.filter((s) => s.status === "active").length;
    return {
      id: row.id,
      name: row.name,
      vendor: row.vendor,
      category: row.category,
      billingCycle: row.billingCycle,
      costPerCycle: row.costPerCycle,
      monthlyCostEstimate: normalizeMonthlyCostIdr(
        row.costPerCycle,
        row.billingCycle,
      ),
      currency: row.currency,
      totalSeats: row.totalSeats,
      activeSeatsCount,
      renewalDate: row.renewalDate,
      renewalStatus: getSubscriptionRenewalStatus(
        row.renewalDate,
        now,
        row.status,
      ),
      ownerDepartmentId: row.ownerDepartmentId,
      ownerDepartmentCode: row.ownerDepartmentCode,
      ownerDepartmentName: row.ownerDepartmentName,
      picEmployeeId: row.picEmployeeId ?? null,
      picEmployeeName: row.picEmployeeName ?? null,
      status: row.status,
      notes: row.notes ?? null,
      seats,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  let departmentTeamSeats: DepartmentTeamSeatItem[] = [];
  if (actor.role === "lead") {
    const teamSeatRows = await db
      .select({
        seatId: subscriptionSeats.id,
        subscriptionId: softwareSubscriptions.id,
        subscriptionName: softwareSubscriptions.name,
        vendor: softwareSubscriptions.vendor,
        category: softwareSubscriptions.category,
        employeeId: employees.id,
        employeeNik: employees.nik,
        employeeName: employees.fullName,
        accountEmail: subscriptionSeats.accountEmail,
        assignedAt: subscriptionSeats.assignedAt,
      })
      .from(subscriptionSeats)
      .innerJoin(
        softwareSubscriptions,
        eq(subscriptionSeats.subscriptionId, softwareSubscriptions.id),
      )
      .innerJoin(employees, eq(subscriptionSeats.employeeId, employees.id))
      .where(
        and(
          eq(employees.departmentId, actor.departmentId),
          eq(subscriptionSeats.status, "active"),
        ),
      )
      .orderBy(asc(employees.fullName), asc(softwareSubscriptions.name));

    departmentTeamSeats = teamSeatRows.map((r) => ({
      seatId: r.seatId,
      subscriptionId: r.subscriptionId,
      subscriptionName: r.subscriptionName,
      vendor: r.vendor,
      category: r.category,
      employeeId: r.employeeId,
      employeeNik: r.employeeNik,
      employeeName: r.employeeName,
      accountEmail: r.accountEmail ?? null,
      assignedAt: r.assignedAt.toISOString(),
    }));
  }

  return {
    accessMode: isManager ? "manage" : "department_readonly",
    subscriptions,
    mySeats: [],
    departmentTeamSeats,
    summary: computeSubscriptionsSummary(subscriptions),
  };
}
