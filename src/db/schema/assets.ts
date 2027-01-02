import { sql } from "drizzle-orm";
import {
  check,
  date,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  assetAllocationModeEnum,
  assetStatusEnum,
  loanStatusEnum,
} from "@/db/schema/enums";
import { departments, employees } from "@/db/schema/organization";

export const assetCategories = pgTable("asset_categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 120 }).notNull().unique(),
  dailyFineOverride: numeric("daily_fine_override", {
    precision: 12,
    scale: 2,
  }),
  maxLoanDaysOverride: integer("max_loan_days_override"),
  gracePeriodDaysOverride: integer("grace_period_days_override"),
  maintenanceDepartmentId: uuid("maintenance_department_id").references(
    () => departments.id,
    { onDelete: "set null" },
  ),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const assets = pgTable("assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: varchar("code", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 150 }).notNull(),
  categoryId: uuid("category_id").references(() => assetCategories.id, {
    onDelete: "restrict",
  }),
  allocationMode: assetAllocationModeEnum("allocation_mode")
    .notNull()
    .default("peminjaman"),
  assignedEmployeeId: uuid("assigned_employee_id").references(
    () => employees.id,
    { onDelete: "set null" },
  ),
  ownerDepartmentId: uuid("owner_department_id").references(
    () => departments.id,
    { onDelete: "set null" },
  ),
  maintenanceDepartmentId: uuid("maintenance_department_id").references(
    () => departments.id,
    { onDelete: "set null" },
  ),
  location: text("location"),
  assignedAt: timestamp("assigned_at", { withTimezone: true }),
  status: assetStatusEnum("status").notNull().default("tersedia"),
  conditionNote: text("condition_note"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const assetLoans = pgTable(
  "asset_loans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    loanNo: varchar("loan_no", { length: 32 }).notNull().unique(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "restrict" }),
    dateBorrow: date("date_borrow").notNull(),
    dateDue: date("date_due").notNull(),
    dateReturn: date("date_return"),
    returnedAt: timestamp("returned_at", { withTimezone: true }),
    status: loanStatusEnum("status").notNull().default("draft"),
    notes: text("notes"),
    dailyFineSnapshot: numeric("daily_fine_snapshot", {
      precision: 12,
      scale: 2,
    }),
    lateDaysSnapshot: integer("late_days_snapshot"),
    fineAmountSnapshot: numeric("fine_amount_snapshot", {
      precision: 12,
      scale: 2,
    }),
    confirmedBy: uuid("confirmed_by").references(() => employees.id, {
      onDelete: "restrict",
    }),
    returnedBy: uuid("returned_by").references(() => employees.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("chk_loan_dates", sql`${table.dateDue} >= ${table.dateBorrow}`),
    uniqueIndex("idx_unique_active_asset_loan")
      .on(table.assetId)
      .where(sql`${table.status} IN ('dipinjam', 'terlambat')`),
  ],
);
