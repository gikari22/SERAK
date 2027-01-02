import { pgEnum } from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
  "employee",
  "lead",
  "hr_ga",
  "admin",
]);

export const employmentStatusEnum = pgEnum("employment_status", [
  "active",
  "frozen",
  "resigned",
  "terminated",
]);

export const employmentContractTypeEnum = pgEnum("employment_contract_type", [
  "harian_lepas",
  "pkwt",
  "pkwtt",
]);

export const rehireStatusEnum = pgEnum("rehire_status", [
  "eligible",
  "review",
  "not_eligible",
]);

export const assetStatusEnum = pgEnum("asset_status", [
  "tersedia",
  "dipinjam",
  "rusak",
]);

export const assetAllocationModeEnum = pgEnum("asset_allocation_mode", [
  "peminjaman",
  "inventaris",
]);

export const loanStatusEnum = pgEnum("loan_status", [
  "draft",
  "dipinjam",
  "terlambat",
  "dikembalikan",
  "dibatalkan",
]);

export const requestTypeEnum = pgEnum("request_type", [
  "leave",
  "permit",
  "overtime",
  "attendance_fix",
]);

export const requestStatusEnum = pgEnum("request_status", [
  "draft",
  "waiting_lead",
  "pending_hr",
  "approved",
  "rejected",
  "cancelled",
]);

export const ticketPriorityEnum = pgEnum("ticket_priority", [
  "low",
  "medium",
  "high",
  "urgent",
]);

export const ticketStatusEnum = pgEnum("ticket_status", [
  "open",
  "in_progress",
  "waiting",
  "resolved",
  "closed",
]);

export const chatterEntityTypeEnum = pgEnum("chatter_entity_type", [
  "asset",
  "asset_loan",
  "request",
  "ticket",
  "employee",
]);

export const subscriptionBillingCycleEnum = pgEnum(
  "subscription_billing_cycle",
  ["monthly", "quarterly", "yearly"],
);

export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "active",
  "paused",
  "cancelled",
]);

export const subscriptionSeatStatusEnum = pgEnum("subscription_seat_status", [
  "active",
  "revoked",
]);

export const announcementCategoryEnum = pgEnum("announcement_category", [
  "pengumuman",
  "memo",
  "sop",
]);
