import fs from "node:fs";
import path from "node:path";
import { getTableName, isTable } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import * as schema from "@/db/schema";

const EXPECTED_TABLES = [
  // Better Auth (4)
  "user",
  "session",
  "account",
  "verification",
  // Organization (3)
  "departments",
  "employees",
  "employment_histories",
  // System & In-App Notifications (8)
  "system_settings",
  "approval_rules",
  "document_sequences",
  "audit_logs",
  "notifications",
  "announcements",
  "announcement_reads",
  "record_notes",
  // Assets (3)
  "asset_categories",
  "assets",
  "asset_loans",
  // Software Subscriptions & SaaS Licenses (2)
  "software_subscriptions",
  "subscription_seats",
  // HR Requests & Escalation (4)
  "leave_balances",
  "requests",
  "request_approvals",
  "approver_delegations",
  // Ticketing (2)
  "tickets",
  "ticket_comments",
] as const;

const EXPECTED_ENUMS = [
  "userRoleEnum",
  "employmentStatusEnum",
  "rehireStatusEnum",
  "assetStatusEnum",
  "assetAllocationModeEnum",
  "loanStatusEnum",
  "requestTypeEnum",
  "requestStatusEnum",
  "ticketPriorityEnum",
  "ticketStatusEnum",
  "employmentContractTypeEnum",
  "chatterEntityTypeEnum",
  "subscriptionBillingCycleEnum",
  "subscriptionStatusEnum",
  "subscriptionSeatStatusEnum",
  "announcementCategoryEnum",
] as const;

function readAllMigrationsSql(): string {
  const migrationsDir = path.resolve(process.cwd(), "src/db/migrations");
  if (!fs.existsSync(migrationsDir)) {
    throw new Error("Directory src/db/migrations does not exist");
  }
  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  if (sqlFiles.length < 2) {
    throw new Error(
      `Expected at least 2 SQL migration files, found ${sqlFiles.length}`,
    );
  }
  return sqlFiles
    .map((file) => fs.readFileSync(path.join(migrationsDir, file), "utf8"))
    .join("\n");
}

describe("db/schema & offline SQL migrations", () => {
  it("exports all 26 tables and 16 enums from src/db/schema/index.ts", () => {
    const exportedTableNames = Object.values(schema)
      .filter((value) => isTable(value))
      .map((table) => getTableName(table));

    for (const tableName of EXPECTED_TABLES) {
      expect(exportedTableNames).toContain(tableName);
    }
    expect(new Set(exportedTableNames).size).toBe(EXPECTED_TABLES.length);

    for (const enumExport of EXPECTED_ENUMS) {
      expect(schema[enumExport]).toBeDefined();
    }

    expect(schema.assetCategories.dailyFineOverride).toBeDefined();
    expect(schema.assetCategories.maxLoanDaysOverride).toBeDefined();
    expect(schema.assetCategories.gracePeriodDaysOverride).toBeDefined();
    expect(schema.assetCategories.maintenanceDepartmentId).toBeDefined();
    expect(schema.assetCategories.updatedAt).toBeDefined();

    expect(schema.assets.allocationMode).toBeDefined();
    expect(schema.assets.assignedEmployeeId).toBeDefined();
    expect(schema.assets.ownerDepartmentId).toBeDefined();
    expect(schema.assets.maintenanceDepartmentId).toBeDefined();
    expect(schema.assets.location).toBeDefined();
    expect(schema.assets.assignedAt).toBeDefined();

    expect(schema.tickets.linkedAssetId).toBeDefined();

    expect(schema.softwareSubscriptions.name).toBeDefined();
    expect(schema.softwareSubscriptions.vendor).toBeDefined();
    expect(schema.softwareSubscriptions.billingCycle).toBeDefined();
    expect(schema.softwareSubscriptions.costPerCycle).toBeDefined();
    expect(schema.softwareSubscriptions.totalSeats).toBeDefined();
    expect(schema.softwareSubscriptions.renewalDate).toBeDefined();
    expect(schema.softwareSubscriptions.ownerDepartmentId).toBeDefined();
    expect(schema.softwareSubscriptions.picEmployeeId).toBeDefined();

    expect(schema.subscriptionSeats.subscriptionId).toBeDefined();
    expect(schema.subscriptionSeats.employeeId).toBeDefined();
    expect(schema.subscriptionSeats.accountEmail).toBeDefined();
    expect(schema.subscriptionSeats.status).toBeDefined();
    expect(schema.subscriptionSeats.revokedAt).toBeDefined();
    expect(schema.subscriptionSeats.revokedBy).toBeDefined();

    // v1.6 Governance & Workflow Pack
    expect(schema.announcements.category).toBeDefined();
    expect(schema.announcements.documentUrl).toBeDefined();
    expect(schema.announcements.isPinned).toBeDefined();
    expect(schema.announcements.requiresAcknowledgment).toBeDefined();
    expect(schema.announcements.isActive).toBeDefined();
    expect(schema.announcements.publishedAt).toBeDefined();
    expect(schema.announcements.expiresAt).toBeDefined();
    expect(schema.announcements.updatedAt).toBeDefined();

    expect(schema.announcementReads.announcementId).toBeDefined();
    expect(schema.announcementReads.employeeId).toBeDefined();
    expect(schema.announcementReads.readAt).toBeDefined();

    expect(schema.approvalRules.escalationHours).toBeDefined();
    expect(schema.approverDelegations.reason).toBeDefined();
    expect(schema.approverDelegations.createdBy).toBeDefined();
    expect(schema.approverDelegations.revokedAt).toBeDefined();
    expect(schema.requests.escalatedAt).toBeDefined();

    // v1.7 Global Feature Flags & Single System Owner Lock
    expect(schema.employees.isSystemOwner).toBeDefined();
    expect(schema.systemSettings.valueJson).toBeDefined();
  });

  it("includes required indexes, check constraints, and append-only audit_logs protection", () => {
    const sql = readAllMigrationsSql();

    // Asset category policy override columns
    expect(sql).toContain("max_loan_days_override");
    expect(sql).toContain("grace_period_days_override");

    // Anti double-borrow partial unique index
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX "idx_unique_active_asset_loan" ON "asset_loans"/,
    );
    expect(sql).toContain("dipinjam");
    expect(sql).toContain("terlambat");

    // Loan date check constraint
    expect(sql).toContain("chk_loan_dates");

    // Escalation scan partial index
    expect(sql).toContain("idx_requests_escalation_scan");
    expect(sql).toContain("waiting_lead");

    // Unread notifications index
    expect(sql).toContain("idx_notifications_unread");

    // Asset inventory allocation & PIC columns
    expect(sql).toContain("asset_allocation_mode");
    expect(sql).toContain("allocation_mode");
    expect(sql).toContain("assigned_employee_id");
    expect(sql).toContain("owner_department_id");
    expect(sql).toContain("assigned_at");

    // Record chatter timeline composite index
    expect(sql).toContain("idx_record_notes_entity_timeline");

    // v1.5 Maintenance routing, ticket-asset link, and SaaS subscriptions
    expect(sql).toContain("maintenance_department_id");
    expect(sql).toContain("linked_asset_id");
    expect(sql).toContain("idx_tickets_linked_asset_id");
    expect(sql).toContain("subscription_billing_cycle");
    expect(sql).toContain("subscription_status");
    expect(sql).toContain("subscription_seat_status");
    expect(sql).toContain("software_subscriptions");
    expect(sql).toContain("subscription_seats");
    expect(sql).toContain("idx_unique_active_subscription_seat");
    expect(sql).toContain("chk_subscription_cost_non_negative");
    expect(sql).toContain("chk_subscription_total_seats_positive");

    // v1.6 Announcements, Memo & SOP + Workflow & Escalation Engine
    expect(sql).toContain("announcement_category");
    expect(sql).toContain("announcement_reads");
    expect(sql).toContain("uq_announcement_reads_announcement_employee");
    expect(sql).toContain("requires_acknowledgment");
    expect(sql).toContain("document_url");
    expect(sql).toContain("escalation_hours");
    expect(sql).toContain("chk_approval_rules_escalation_hours");
    expect(sql).toContain("revoked_at");
    expect(sql).toContain("idx_requests_pending_escalation_sweep");

    // v1.7 Single System Owner Lock & Global Feature Flags
    expect(sql).toContain("is_system_owner");
    expect(sql).toContain("idx_employees_single_system_owner");
    expect(sql).toContain("enabled_modules");

    // Double append-only protection on audit_logs (REVOKE + TRIGGER)
    expect(sql).toMatch(/REVOKE UPDATE,\s*DELETE ON "audit_logs" FROM PUBLIC/i);
    expect(sql).toContain("trg_audit_logs_append_only");
    expect(sql).toMatch(
      /BEFORE UPDATE OR DELETE ON "audit_logs"/i,
    );
  });

  it("enforces zero hard-delete (no ON DELETE CASCADE on domain/history tables)", () => {
    const sql = readAllMigrationsSql();
    const statements = sql.split("--> statement-breakpoint");

    const protectedTargets = [
      '"employees"',
      '"departments"',
      '"assets"',
      '"asset_loans"',
      '"requests"',
      '"tickets"',
      '"audit_logs"',
      '"software_subscriptions"',
      '"subscription_seats"',
      '"announcements"',
      '"announcement_reads"',
    ];

    for (const statement of statements) {
      if (!/ON DELETE cascade/i.test(statement)) {
        continue;
      }
      for (const target of protectedTargets) {
        expect(statement).not.toContain(`REFERENCES "public".${target}`);
        expect(statement).not.toContain(`REFERENCES ${target}`);
      }
    }
  });
});
