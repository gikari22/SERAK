import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { assetCategories, assetLoans, assets } from "@/db/schema/assets";
import { departments, employees } from "@/db/schema/organization";
import {
  getDemoAssetCatalog,
  getDemoAssetCategories,
  getDemoAssetLoans,
  isDemoMode,
} from "@/shared/lib/demo";
import type {
  AssetCatalogItem,
  AssetCategoryRecord,
  AssetLoanRecord,
} from "@/features/assets/types";

function toNumberOrNull(value: string | null): number | null {
  return value === null ? null : Number(value);
}

export async function listAssetCategories(): Promise<AssetCategoryRecord[]> {
  if (isDemoMode()) {
    return getDemoAssetCategories();
  }
  const db = getDb();
  const maintenanceDept = alias(departments, "category_maintenance_dept");
  const rows = await db
    .select({
      id: assetCategories.id,
      name: assetCategories.name,
      dailyFineOverride: assetCategories.dailyFineOverride,
      maxLoanDaysOverride: assetCategories.maxLoanDaysOverride,
      gracePeriodDaysOverride: assetCategories.gracePeriodDaysOverride,
      maintenanceDepartmentId: assetCategories.maintenanceDepartmentId,
      maintenanceDepartmentCode: maintenanceDept.code,
      maintenanceDepartmentName: maintenanceDept.name,
    })
    .from(assetCategories)
    .leftJoin(
      maintenanceDept,
      eq(assetCategories.maintenanceDepartmentId, maintenanceDept.id),
    )
    .orderBy(asc(assetCategories.name));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    dailyFineOverride: toNumberOrNull(row.dailyFineOverride),
    maxLoanDaysOverride: row.maxLoanDaysOverride,
    gracePeriodDaysOverride: row.gracePeriodDaysOverride,
    maintenanceDepartmentId: row.maintenanceDepartmentId ?? null,
    maintenanceDepartmentCode: row.maintenanceDepartmentCode ?? null,
    maintenanceDepartmentName: row.maintenanceDepartmentName ?? null,
  }));
}

export async function listAssetCatalog(): Promise<AssetCatalogItem[]> {
  if (isDemoMode()) {
    return getDemoAssetCatalog();
  }
  const db = getDb();
  const assignedEmployee = alias(employees, "assigned_employee");
  const maintenanceDept = alias(departments, "asset_maintenance_dept");

  const [rows, activeLoans, activeLeads] = await Promise.all([
    db
      .select({
        id: assets.id,
        code: assets.code,
        name: assets.name,
        categoryId: assets.categoryId,
        categoryName: assetCategories.name,
        allocationMode: assets.allocationMode,
        assignedEmployeeId: assets.assignedEmployeeId,
        assignedEmployeeName: assignedEmployee.fullName,
        ownerDepartmentId: assets.ownerDepartmentId,
        ownerDepartmentCode: departments.code,
        ownerDepartmentName: departments.name,
        maintenanceDepartmentId: assets.maintenanceDepartmentId,
        maintenanceDepartmentCode: maintenanceDept.code,
        maintenanceDepartmentName: maintenanceDept.name,
        location: assets.location,
        assignedAt: assets.assignedAt,
        status: assets.status,
        conditionNote: assets.conditionNote,
        createdAt: assets.createdAt,
        updatedAt: assets.updatedAt,
      })
      .from(assets)
      .leftJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
      .leftJoin(
        assignedEmployee,
        eq(assets.assignedEmployeeId, assignedEmployee.id),
      )
      .leftJoin(departments, eq(assets.ownerDepartmentId, departments.id))
      .leftJoin(
        maintenanceDept,
        eq(assets.maintenanceDepartmentId, maintenanceDept.id),
      )
      .orderBy(asc(assets.code)),
    db
      .select({
        assetId: assetLoans.assetId,
        borrowerName: employees.fullName,
      })
      .from(assetLoans)
      .innerJoin(employees, eq(assetLoans.employeeId, employees.id))
      .where(inArray(assetLoans.status, ["dipinjam", "terlambat"])),
    db
      .select({
        departmentId: employees.departmentId,
        fullName: employees.fullName,
      })
      .from(employees)
      .where(and(eq(employees.role, "lead"), eq(employees.status, "active")))
      .orderBy(asc(employees.fullName)),
  ]);

  const activeBorrowerByAssetId = new Map(
    activeLoans.map((loan) => [loan.assetId, loan.borrowerName]),
  );

  const leadNameByDepartmentId = new Map<string, string>();
  for (const lead of activeLeads) {
    if (!leadNameByDepartmentId.has(lead.departmentId)) {
      leadNameByDepartmentId.set(lead.departmentId, lead.fullName);
    }
  }

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    categoryId: row.categoryId ?? "",
    categoryName: row.categoryName ?? "Tanpa Kategori",
    allocationMode: row.allocationMode,
    assignedEmployeeId: row.assignedEmployeeId,
    assignedEmployeeName: row.assignedEmployeeName ?? null,
    ownerDepartmentId: row.ownerDepartmentId,
    ownerDepartmentCode: row.ownerDepartmentCode ?? null,
    ownerDepartmentName: row.ownerDepartmentName ?? null,
    departmentLeadName:
      row.ownerDepartmentId && !row.assignedEmployeeId
        ? (leadNameByDepartmentId.get(row.ownerDepartmentId) ?? null)
        : null,
    maintenanceDepartmentId: row.maintenanceDepartmentId ?? null,
    maintenanceDepartmentCode: row.maintenanceDepartmentCode ?? null,
    maintenanceDepartmentName: row.maintenanceDepartmentName ?? null,
    location: row.location ?? null,
    assignedAt: row.assignedAt ? row.assignedAt.toISOString() : null,
    status: row.status,
    conditionNote: row.conditionNote,
    currentBorrowerName:
      row.status === "dipinjam"
        ? (activeBorrowerByAssetId.get(row.id) ?? null)
        : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function listAssetLoans(options?: {
  employeeId?: string;
}): Promise<AssetLoanRecord[]> {
  if (isDemoMode()) {
    return getDemoAssetLoans(options);
  }
  const db = getDb();
  const confirmer = alias(employees, "confirmer");
  const returner = alias(employees, "returner");

  const baseQuery = db
    .select({
      id: assetLoans.id,
      loanNo: assetLoans.loanNo,
      employeeId: assetLoans.employeeId,
      borrowerNik: employees.nik,
      borrowerName: employees.fullName,
      borrowerDepartment: departments.name,
      assetId: assetLoans.assetId,
      assetCode: assets.code,
      assetName: assets.name,
      categoryId: assets.categoryId,
      categoryName: assetCategories.name,
      dateBorrow: assetLoans.dateBorrow,
      dateDue: assetLoans.dateDue,
      dateReturn: assetLoans.dateReturn,
      returnedAt: assetLoans.returnedAt,
      status: assetLoans.status,
      notes: assetLoans.notes,
      dailyFineSnapshot: assetLoans.dailyFineSnapshot,
      lateDaysSnapshot: assetLoans.lateDaysSnapshot,
      fineAmountSnapshot: assetLoans.fineAmountSnapshot,
      confirmedByName: confirmer.fullName,
      returnedByName: returner.fullName,
      createdAt: assetLoans.createdAt,
      updatedAt: assetLoans.updatedAt,
    })
    .from(assetLoans)
    .innerJoin(assets, eq(assetLoans.assetId, assets.id))
    .leftJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
    .innerJoin(employees, eq(assetLoans.employeeId, employees.id))
    .leftJoin(departments, eq(employees.departmentId, departments.id))
    .leftJoin(confirmer, eq(assetLoans.confirmedBy, confirmer.id))
    .leftJoin(returner, eq(assetLoans.returnedBy, returner.id));

  const rows = options?.employeeId
    ? await baseQuery
        .where(eq(assetLoans.employeeId, options.employeeId))
        .orderBy(desc(assetLoans.createdAt))
    : await baseQuery.orderBy(desc(assetLoans.createdAt));

  return rows.map((row) => ({
    id: row.id,
    loanNo: row.loanNo,
    employeeId: row.employeeId,
    borrowerNik: row.borrowerNik,
    borrowerName: row.borrowerName,
    borrowerDepartment: row.borrowerDepartment ?? "-",
    assetId: row.assetId,
    assetCode: row.assetCode,
    assetName: row.assetName,
    categoryId: row.categoryId ?? "",
    categoryName: row.categoryName ?? "Tanpa Kategori",
    dateBorrow: row.dateBorrow,
    dateDue: row.dateDue,
    dateReturn: row.dateReturn,
    returnedAt: row.returnedAt ? row.returnedAt.toISOString() : null,
    status: row.status,
    notes: row.notes,
    dailyFineSnapshot: toNumberOrNull(row.dailyFineSnapshot),
    lateDaysSnapshot: row.lateDaysSnapshot,
    fineAmountSnapshot: toNumberOrNull(row.fineAmountSnapshot),
    confirmedByName: row.confirmedByName,
    returnedByName: row.returnedByName,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}