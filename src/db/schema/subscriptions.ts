import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  subscriptionBillingCycleEnum,
  subscriptionSeatStatusEnum,
  subscriptionStatusEnum,
} from "@/db/schema/enums";
import { departments, employees } from "@/db/schema/organization";

export const softwareSubscriptions = pgTable(
  "software_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 150 }).notNull(),
    vendor: varchar("vendor", { length: 120 }).notNull(),
    category: varchar("category", { length: 80 }).notNull(),
    billingCycle: subscriptionBillingCycleEnum("billing_cycle")
      .notNull()
      .default("monthly"),
    costPerCycle: integer("cost_per_cycle").notNull(),
    currency: varchar("currency", { length: 8 }).notNull().default("IDR"),
    totalSeats: integer("total_seats").notNull().default(1),
    renewalDate: date("renewal_date").notNull(),
    ownerDepartmentId: uuid("owner_department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    picEmployeeId: uuid("pic_employee_id").references(() => employees.id, {
      onDelete: "set null",
    }),
    status: subscriptionStatusEnum("status").notNull().default("active"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("chk_subscription_cost_non_negative", sql`${table.costPerCycle} >= 0`),
    check("chk_subscription_total_seats_positive", sql`${table.totalSeats} >= 1`),
    index("idx_software_subscriptions_owner_dept").on(table.ownerDepartmentId),
    index("idx_software_subscriptions_renewal_date").on(table.renewalDate),
  ],
);

export const subscriptionSeats = pgTable(
  "subscription_seats",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => softwareSubscriptions.id, { onDelete: "restrict" }),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    accountEmail: varchar("account_email", { length: 180 }),
    status: subscriptionSeatStatusEnum("status").notNull().default("active"),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => employees.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
  },
  (table) => [
    uniqueIndex("idx_unique_active_subscription_seat")
      .on(table.subscriptionId, table.employeeId)
      .where(sql`${table.status} = 'active'`),
    index("idx_subscription_seats_employee_active")
      .on(table.employeeId)
      .where(sql`${table.status} = 'active'`),
  ],
);
