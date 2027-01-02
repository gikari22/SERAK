import {
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { assets } from "@/db/schema/assets";
import { ticketPriorityEnum, ticketStatusEnum } from "@/db/schema/enums";
import { departments, employees } from "@/db/schema/organization";

export const tickets = pgTable(
  "tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketNo: varchar("ticket_no", { length: 32 }).notNull().unique(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    sourceDepartmentId: uuid("source_department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    targetDepartmentId: uuid("target_department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    assigneeId: uuid("assignee_id").references(() => employees.id, {
      onDelete: "restrict",
    }),
    linkedAssetId: uuid("linked_asset_id").references(() => assets.id, {
      onDelete: "set null",
    }),
    category: varchar("category", { length: 80 }).notNull(),
    priority: ticketPriorityEnum("priority").notNull().default("medium"),
    status: ticketStatusEnum("status").notNull().default("open"),
    title: varchar("title", { length: 180 }).notNull(),
    description: text("description").notNull(),
    attachmentKey: text("attachment_key"),
    erpRefNumber: varchar("erp_ref_number", { length: 80 }),
    slaDueAt: timestamp("sla_due_at", { withTimezone: true }).notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("idx_tickets_linked_asset_id").on(table.linkedAssetId)],
);

export const ticketComments = pgTable("ticket_comments", {
  id: uuid("id").defaultRandom().primaryKey(),
  ticketId: uuid("ticket_id")
    .notNull()
    .references(() => tickets.id, { onDelete: "restrict" }),
  authorId: uuid("author_id")
    .notNull()
    .references(() => employees.id, { onDelete: "restrict" }),
  body: text("body").notNull(),
  attachmentKey: text("attachment_key"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
