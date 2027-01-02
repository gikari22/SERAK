import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  date,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { user } from "@/db/schema/auth";
import {
  employmentContractTypeEnum,
  employmentStatusEnum,
  rehireStatusEnum,
  userRoleEnum,
} from "@/db/schema/enums";

export const departments = pgTable("departments", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  erpDepartmentId: varchar("erp_department_id", { length: 64 }),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const employees = pgTable(
  "employees",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    authUserId: text("auth_user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "restrict" }),
    nik: varchar("nik", { length: 32 }).notNull().unique(),
    erpEmployeeId: varchar("erp_employee_id", { length: 64 }).unique(),
    fullName: varchar("full_name", { length: 150 }).notNull(),
    email: varchar("email", { length: 150 }).unique(),
    phone: varchar("phone", { length: 30 }),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    managerId: uuid("manager_id").references((): AnyPgColumn => employees.id, {
      onDelete: "restrict",
    }),
    role: userRoleEnum("role").notNull().default("employee"),
    isSystemOwner: boolean("is_system_owner").notNull().default(false),
    status: employmentStatusEnum("status").notNull().default("active"),
    contractType: employmentContractTypeEnum("contract_type")
      .notNull()
      .default("pkwt"),
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    rehireEligible: rehireStatusEnum("rehire_eligible"),
    currentJoinDate: date("current_join_date").notNull(),
    exitDate: date("exit_date"),
    exitReason: text("exit_reason"),
    hrNotes: text("hr_notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_employees_single_system_owner")
      .on(table.isSystemOwner)
      .where(sql`${table.isSystemOwner} = true`),
  ],
);

export const employmentHistories = pgTable(
  "employment_histories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    periodNo: integer("period_no").notNull(),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    jobTitle: varchar("job_title", { length: 120 }),
    joinDate: date("join_date").notNull(),
    endDate: date("end_date"),
    exitType: employmentStatusEnum("exit_type"),
    exitReason: text("exit_reason"),
    rehireEligible: rehireStatusEnum("rehire_eligible"),
    recordedBy: uuid("recorded_by").references(() => employees.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("uq_employment_histories_emp_period").on(
      table.employeeId,
      table.periodNo,
    ),
  ],
);
