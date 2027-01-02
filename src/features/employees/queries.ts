import { and, asc, count, desc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import {
  assetCategories,
  assetLoans,
  assets,
  departments,
  employees,
  employmentHistories,
  requests,
  softwareSubscriptions,
  subscriptionSeats,
  tickets,
} from "@/db/schema";
import {
  getDemoActiveApproverCandidates,
  getDemoActiveDepartments,
  getDemoEmployeeDetail,
  getDemoEmployeeOffboardingClearance,
  getDemoEmployees,
  getDemoOffboardingWorkload,
  isDemoMode,
} from "@/shared/lib/demo";
import type {
  ApproverOption,
  DepartmentOption,
  EmployeeDetailBundle,
  EmployeeFilterInput,
  EmployeeListItem,
  EmployeeOffboardingClearance,
  OffboardingWorkloadSummary,
} from "@/features/employees/types";

export async function listActiveDepartments(): Promise<DepartmentOption[]> {
  if (isDemoMode()) {
    return getDemoActiveDepartments();
  }
  return getDb()
    .select({
      id: departments.id,
      code: departments.code,
      name: departments.name,
    })
    .from(departments)
    .where(eq(departments.isActive, true))
    .orderBy(asc(departments.name));
}

export async function listActiveApproverCandidates(
  excludeEmployeeId?: string,
): Promise<ApproverOption[]> {
  if (isDemoMode()) {
    return getDemoActiveApproverCandidates(excludeEmployeeId);
  }
  const conditions = [eq(employees.status, "active")];
  if (excludeEmployeeId) {
    conditions.push(ne(employees.id, excludeEmployeeId));
  }

  return getDb()
    .select({
      id: employees.id,
      nik: employees.nik,
      fullName: employees.fullName,
      role: employees.role,
      departmentName: departments.name,
    })
    .from(employees)
    .innerJoin(departments, eq(departments.id, employees.departmentId))
    .where(and(...conditions))
    .orderBy(asc(employees.fullName));
}

export async function listEmployees(
  filters: EmployeeFilterInput = {},
): Promise<EmployeeListItem[]> {
  if (isDemoMode()) {
    return getDemoEmployees(filters);
  }
  const managers = alias(employees, "managers");
  const conditions = [];

  if (filters.status && filters.status !== "all") {
    conditions.push(eq(employees.status, filters.status));
  }
  if (filters.departmentId && filters.departmentId !== "all") {
    conditions.push(eq(employees.departmentId, filters.departmentId));
  }
  const search = filters.search?.trim();
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      or(
        ilike(employees.nik, pattern),
        ilike(employees.fullName, pattern),
        ilike(employees.email, pattern),
      ),
    );
  }

  const baseQuery = getDb()
    .select({
      id: employees.id,
      nik: employees.nik,
      fullName: employees.fullName,
      email: employees.email,
      phone: employees.phone,
      departmentId: employees.departmentId,
      departmentCode: departments.code,
      departmentName: departments.name,
      managerId: employees.managerId,
      managerName: managers.fullName,
      role: employees.role,
      status: employees.status,
      contractType: employees.contractType,
      mustChangePassword: employees.mustChangePassword,
      rehireEligible: employees.rehireEligible,
      currentJoinDate: employees.currentJoinDate,
      exitDate: employees.exitDate,
    })
    .from(employees)
    .innerJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(managers, eq(managers.id, employees.managerId));

  const rows =
    conditions.length > 0
      ? await baseQuery
          .where(and(...conditions))
          .orderBy(asc(employees.status), asc(employees.fullName))
      : await baseQuery.orderBy(asc(employees.status), asc(employees.fullName));

  return rows;
}

export async function getEmployeeOffboardingClearance(
  employeeId: string,
): Promise<EmployeeOffboardingClearance> {
  if (isDemoMode()) {
    return getDemoEmployeeOffboardingClearance(employeeId);
  }
  const db = getDb();

  const [permanentRows, activeLoanRows, activeSeatRows] = await Promise.all([
    db
      .select({
        id: assets.id,
        code: assets.code,
        name: assets.name,
        categoryName: assetCategories.name,
        location: assets.location,
        assignedAt: assets.assignedAt,
        status: assets.status,
      })
      .from(assets)
      .leftJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .where(
        and(
          eq(assets.allocationMode, "inventaris"),
          eq(assets.assignedEmployeeId, employeeId),
        ),
      )
      .orderBy(asc(assets.code)),
    db
      .select({
        id: assetLoans.id,
        loanNo: assetLoans.loanNo,
        assetId: assetLoans.assetId,
        assetCode: assets.code,
        assetName: assets.name,
        dateBorrow: assetLoans.dateBorrow,
        dateDue: assetLoans.dateDue,
        status: assetLoans.status,
      })
      .from(assetLoans)
      .innerJoin(assets, eq(assetLoans.assetId, assets.id))
      .where(
        and(
          eq(assetLoans.employeeId, employeeId),
          inArray(assetLoans.status, ["dipinjam", "terlambat"]),
        ),
      )
      .orderBy(asc(assetLoans.dateDue)),
    db
      .select({
        id: subscriptionSeats.id,
        subscriptionId: softwareSubscriptions.id,
        subscriptionName: softwareSubscriptions.name,
        vendor: softwareSubscriptions.vendor,
        category: softwareSubscriptions.category,
        accountEmail: subscriptionSeats.accountEmail,
        assignedAt: subscriptionSeats.assignedAt,
      })
      .from(subscriptionSeats)
      .innerJoin(
        softwareSubscriptions,
        eq(subscriptionSeats.subscriptionId, softwareSubscriptions.id),
      )
      .where(
        and(
          eq(subscriptionSeats.employeeId, employeeId),
          eq(subscriptionSeats.status, "active"),
        ),
      )
      .orderBy(asc(softwareSubscriptions.name)),
  ]);

  const permanentAssets = permanentRows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    categoryName: row.categoryName ?? "Tanpa Kategori",
    location: row.location ?? null,
    assignedAt: row.assignedAt ? row.assignedAt.toISOString() : null,
    status: row.status,
  }));

  const activeLoans = activeLoanRows.map((row) => ({
    id: row.id,
    loanNo: row.loanNo,
    assetId: row.assetId,
    assetCode: row.assetCode,
    assetName: row.assetName,
    dateBorrow: row.dateBorrow,
    dateDue: row.dateDue,
    status: row.status === "terlambat" ? ("terlambat" as const) : ("dipinjam" as const),
  }));

  const activeSubscriptionSeats = activeSeatRows.map((row) => ({
    id: row.id,
    subscriptionId: row.subscriptionId,
    subscriptionName: row.subscriptionName,
    vendor: row.vendor,
    category: row.category,
    accountEmail: row.accountEmail ?? null,
    assignedAt: row.assignedAt.toISOString(),
  }));

  return {
    employeeId,
    permanentAssets,
    activeLoans,
    activeSubscriptionSeats,
    totalClearanceItems:
      permanentAssets.length +
      activeLoans.length +
      activeSubscriptionSeats.length,
  };
}

export async function getOffboardingWorkloadSummary(
  employeeId: string,
): Promise<OffboardingWorkloadSummary> {
  if (isDemoMode()) {
    return getDemoOffboardingWorkload(employeeId);
  }
  const db = getDb();

  const [
    [activeLoans],
    [permanentAssets],
    [activeSeats],
    [pendingOwn],
    [pendingLead],
    [subordinates],
    [openTickets],
  ] = await Promise.all([
    db
      .select({ total: count() })
      .from(assetLoans)
      .where(
        and(
          eq(assetLoans.employeeId, employeeId),
          inArray(assetLoans.status, ["dipinjam", "terlambat"]),
        ),
      ),
    db
      .select({ total: count() })
      .from(assets)
      .where(
        and(
          eq(assets.allocationMode, "inventaris"),
          eq(assets.assignedEmployeeId, employeeId),
        ),
      ),
    db
      .select({ total: count() })
      .from(subscriptionSeats)
      .where(
        and(
          eq(subscriptionSeats.employeeId, employeeId),
          eq(subscriptionSeats.status, "active"),
        ),
      ),
    db
      .select({ total: count() })
      .from(requests)
      .where(
        and(
          eq(requests.requesterId, employeeId),
          inArray(requests.status, ["draft", "waiting_lead", "pending_hr"]),
        ),
      ),
    db
      .select({ total: count() })
      .from(requests)
      .where(
        and(
          eq(requests.currentLeadId, employeeId),
          eq(requests.status, "waiting_lead"),
        ),
      ),
    db
      .select({ total: count() })
      .from(employees)
      .where(
        and(
          eq(employees.managerId, employeeId),
          eq(employees.status, "active"),
        ),
      ),
    db
      .select({ total: count() })
      .from(tickets)
      .where(
        and(
          eq(tickets.assigneeId, employeeId),
          inArray(tickets.status, ["open", "in_progress", "waiting"]),
        ),
      ),
  ]);

  return {
    activeAssetLoansCount: Number(activeLoans?.total ?? 0),
    permanentInventoryAssetsCount: Number(permanentAssets?.total ?? 0),
    activeSubscriptionSeatsCount: Number(activeSeats?.total ?? 0),
    pendingOwnRequestsCount: Number(pendingOwn?.total ?? 0),
    pendingLeadApprovalsCount: Number(pendingLead?.total ?? 0),
    directSubordinatesCount: Number(subordinates?.total ?? 0),
    assignedOpenTicketsCount: Number(openTickets?.total ?? 0),
  };
}

export async function getEmployeeDetailWithHistory(
  employeeId: string,
): Promise<EmployeeDetailBundle | null> {
  if (isDemoMode()) {
    return getDemoEmployeeDetail(employeeId);
  }
  const db = getDb();
  const managers = alias(employees, "managers");

  const [row] = await db
    .select({
      id: employees.id,
      nik: employees.nik,
      erpEmployeeId: employees.erpEmployeeId,
      fullName: employees.fullName,
      email: employees.email,
      phone: employees.phone,
      departmentId: employees.departmentId,
      departmentCode: departments.code,
      departmentName: departments.name,
      managerId: employees.managerId,
      managerName: managers.fullName,
      role: employees.role,
      status: employees.status,
      contractType: employees.contractType,
      mustChangePassword: employees.mustChangePassword,
      rehireEligible: employees.rehireEligible,
      currentJoinDate: employees.currentJoinDate,
      exitDate: employees.exitDate,
      exitReason: employees.exitReason,
      hrNotes: employees.hrNotes,
    })
    .from(employees)
    .innerJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(managers, eq(managers.id, employees.managerId))
    .where(eq(employees.id, employeeId))
    .limit(1);

  if (!row) {
    return null;
  }

  const [histories, workload, clearance, [loanStats], [reqStats], [ticketStats]] =
    await Promise.all([
      db
        .select({
          id: employmentHistories.id,
          periodNo: employmentHistories.periodNo,
          departmentCode: departments.code,
          departmentName: departments.name,
          jobTitle: employmentHistories.jobTitle,
          joinDate: employmentHistories.joinDate,
          endDate: employmentHistories.endDate,
          exitType: employmentHistories.exitType,
          exitReason: employmentHistories.exitReason,
          rehireEligible: employmentHistories.rehireEligible,
        })
        .from(employmentHistories)
        .innerJoin(
          departments,
          eq(departments.id, employmentHistories.departmentId),
        )
        .where(eq(employmentHistories.employeeId, employeeId))
        .orderBy(desc(employmentHistories.periodNo)),
      getOffboardingWorkloadSummary(employeeId),
      getEmployeeOffboardingClearance(employeeId),
      db
        .select({
          totalLoans: count(),
          lateLoans: sql<number>`COUNT(*) FILTER (WHERE ${assetLoans.status} = 'terlambat' OR COALESCE(${assetLoans.lateDaysSnapshot}, 0) > 0)`,
          totalFines: sql<string>`COALESCE(SUM(${assetLoans.fineAmountSnapshot}), 0)`,
        })
        .from(assetLoans)
        .where(eq(assetLoans.employeeId, employeeId)),
      db
        .select({ totalRequests: count() })
        .from(requests)
        .where(eq(requests.requesterId, employeeId)),
      db
        .select({ totalTickets: count() })
        .from(tickets)
        .where(eq(tickets.reporterId, employeeId)),
    ]);

  return {
    employee: row,
    histories,
    workload,
    clearance,
    trackRecord: {
      totalAssetLoans: Number(loanStats?.totalLoans ?? 0),
      lateAssetLoansCount: Number(loanStats?.lateLoans ?? 0),
      totalFineAmount: Number(loanStats?.totalFines ?? 0),
      totalHrRequests: Number(reqStats?.totalRequests ?? 0),
      totalTicketsReported: Number(ticketStats?.totalTickets ?? 0),
    },
  };
}
