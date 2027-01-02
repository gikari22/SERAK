import {
  bigserial,
  boolean,
  index,
  inet,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  announcementCategoryEnum,
  chatterEntityTypeEnum,
  requestTypeEnum,
} from "@/db/schema/enums";
import { departments, employees } from "@/db/schema/organization";

export const systemSettings = pgTable("system_settings", {
  key: varchar("key", { length: 80 }).primaryKey(),
  valueJson: jsonb("value_json").notNull(),
  description: text("description"),
  updatedBy: uuid("updated_by").references(() => employees.id, {
    onDelete: "restrict",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const approvalRules = pgTable("approval_rules", {
  id: uuid("id").defaultRandom().primaryKey(),
  requestType: requestTypeEnum("request_type").notNull().unique(),
  warningAfterMinutes: integer("warning_after_minutes").notNull(),
  escalateAfterMinutes: integer("escalate_after_minutes").notNull(),
  escalationHours: integer("escalation_hours").notNull().default(48),
  isActive: boolean("is_active").notNull().default(true),
  updatedBy: uuid("updated_by").references(() => employees.id, {
    onDelete: "restrict",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const documentSequences = pgTable(
  "document_sequences",
  {
    docType: varchar("doc_type", { length: 32 }).notNull(),
    year: integer("year").notNull(),
    lastNumber: integer("last_number").notNull().default(0),
  },
  (table) => [
    primaryKey({
      name: "pk_document_sequences",
      columns: [table.docType, table.year],
    }),
  ],
);

export const auditLogs = pgTable("audit_logs", {
  id: bigserial("id", { mode: "bigint" }).primaryKey(),
  actorEmployeeId: uuid("actor_employee_id").references(() => employees.id, {
    onDelete: "restrict",
  }),
  actorRole: varchar("actor_role", { length: 32 }),
  action: varchar("action", { length: 80 }).notNull(),
  entityType: varchar("entity_type", { length: 64 }).notNull(),
  entityId: text("entity_id"),
  beforeData: jsonb("before_data"),
  afterData: jsonb("after_data"),
  ipAddress: inet("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    type: varchar("type", { length: 64 }).notNull(),
    title: varchar("title", { length: 150 }).notNull(),
    message: text("message").notNull(),
    targetUrl: varchar("target_url", { length: 255 }),
    isRead: boolean("is_read").notNull().default(false),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_notifications_unread").on(
      table.employeeId,
      table.isRead,
      table.createdAt,
    ),
  ],
);

export const announcements = pgTable(
  "announcements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    category: announcementCategoryEnum("category")
      .notNull()
      .default("pengumuman"),
    title: varchar("title", { length: 160 }).notNull(),
    content: text("content").notNull(),
    documentUrl: text("document_url"),
    targetDepartmentId: uuid("target_department_id").references(
      () => departments.id,
      { onDelete: "set null" },
    ),
    isPinned: boolean("is_pinned").notNull().default(false),
    requiresAcknowledgment: boolean("requires_acknowledgment")
      .notNull()
      .default(false),
    isActive: boolean("is_active").notNull().default(true),
    publishedAt: timestamp("published_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_announcements_active_pinned_published").on(
      table.isActive,
      table.isPinned,
      table.publishedAt,
    ),
    index("idx_announcements_target_dept").on(table.targetDepartmentId),
  ],
);

export const announcementReads = pgTable(
  "announcement_reads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    announcementId: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "restrict" }),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    readAt: timestamp("read_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_announcement_reads_announcement_employee").on(
      table.announcementId,
      table.employeeId,
    ),
    index("idx_announcement_reads_employee").on(table.employeeId),
  ],
);

export const recordNotes = pgTable(
  "record_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: chatterEntityTypeEnum("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    body: text("body").notNull(),
    isInternal: boolean("is_internal").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_record_notes_entity_timeline").on(
      table.entityType,
      table.entityId,
      table.createdAt,
    ),
  ],
);
