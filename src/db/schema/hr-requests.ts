import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { requestStatusEnum, requestTypeEnum } from "@/db/schema/enums";
import { departments, employees } from "@/db/schema/organization";

export const leaveBalances = pgTable(
  "leave_balances",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    year: integer("year").notNull(),
    leaveType: varchar("leave_type", { length: 40 })
      .notNull()
      .default("tahunan"),
    quotaDays: numeric("quota_days", { precision: 5, scale: 2 })
      .notNull()
      .default("12.00"),
    usedDays: numeric("used_days", { precision: 5, scale: 2 })
      .notNull()
      .default("0.00"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("uq_leave_balances_emp_year_type").on(
      table.employeeId,
      table.year,
      table.leaveType,
    ),
  ],
);

export const requests = pgTable(
  "requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestNo: varchar("request_no", { length: 32 }).notNull().unique(),
    type: requestTypeEnum("type").notNull(),
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    currentLeadId: uuid("current_lead_id").references(() => employees.id, {
      onDelete: "restrict",
    }),
    status: requestStatusEnum("status").notNull().default("draft"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    leadWarningAt: timestamp("lead_warning_at", { withTimezone: true }),
    leadDeadlineAt: timestamp("lead_deadline_at", { withTimezone: true }),
    warningSentAt: timestamp("warning_sent_at", { withTimezone: true }),
    escalatedFromLead: boolean("escalated_from_lead").notNull().default(false),
    escalatedAt: timestamp("escalated_at", { withTimezone: true }),
    payload: jsonb("payload").notNull(),
    attachmentKey: text("attachment_key"),
    rejectReason: text("reject_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_requests_escalation_scan")
      .on(table.status, table.leadDeadlineAt)
      .where(sql`${table.status} = 'waiting_lead'`),
    index("idx_requests_pending_escalation_sweep")
      .on(table.status, table.leadDeadlineAt)
      .where(
        sql`${table.status} = 'waiting_lead' AND ${table.escalatedAt} IS NULL`,
      ),
  ],
);

export const requestApprovals = pgTable("request_approvals", {
  id: uuid("id").defaultRandom().primaryKey(),
  requestId: uuid("request_id")
    .notNull()
    .references(() => requests.id, { onDelete: "restrict" }),
  stepLevel: integer("step_level").notNull(),
  actorId: uuid("actor_id").references(() => employees.id, {
    onDelete: "restrict",
  }),
  action: varchar("action", { length: 32 }).notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const approverDelegations = pgTable(
  "approver_delegations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    delegateId: uuid("delegate_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    reason: text("reason"),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").references(() => employees.id, {
      onDelete: "restrict",
    }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_approver_delegations_active_dates").on(
      table.leadId,
      table.isActive,
      table.startDate,
      table.endDate,
    ),
    index("idx_approver_delegations_delegate_active").on(
      table.delegateId,
      table.isActive,
      table.startDate,
      table.endDate,
    ),
  ],
);
