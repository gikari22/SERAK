import type { UserRole } from "@/shared/constants/roles";

export const CHATTER_ENTITY_TYPES = [
  "asset",
  "asset_loan",
  "request",
  "ticket",
  "employee",
] as const;

export type ChatterEntityType = (typeof CHATTER_ENTITY_TYPES)[number];

export type ChatterTimelineKind = "audit" | "note";

export const AUDIT_ENTITY_TYPE_ALIASES: Record<
  ChatterEntityType,
  readonly string[]
> = {
  asset: ["asset", "assets"],
  asset_loan: ["asset_loan", "asset_loans"],
  request: ["request", "requests", "hr_request", "hr_requests"],
  ticket: ["ticket", "tickets"],
  employee: ["employee", "employees"],
};

export interface ChatterActor {
  id: string;
  nik?: string;
  fullName?: string;
  role: UserRole;
  departmentId: string;
}

export interface ChatterAuditTimelineItem {
  id: string;
  kind: "audit";
  entityType: ChatterEntityType;
  entityId: string;
  action: string;
  actionLabel: string;
  detailText: string | null;
  actorId: string | null;
  actorName: string;
  actorNik: string | null;
  actorRole: UserRole | null;
  actorRoleLabel: string;
  createdAt: string;
  createdAtWib: string;
}

export interface ChatterNoteTimelineItem {
  id: string;
  kind: "note";
  entityType: ChatterEntityType;
  entityId: string;
  body: string;
  isInternal: boolean;
  actorId: string;
  actorName: string;
  actorNik: string | null;
  actorRole: UserRole;
  actorRoleLabel: string;
  createdAt: string;
  createdAtWib: string;
}

export type ChatterTimelineItem =
  | ChatterAuditTimelineItem
  | ChatterNoteTimelineItem;

export interface RawChatterNoteRecord {
  id: string;
  entityType: ChatterEntityType;
  entityId: string;
  authorId: string;
  authorNik: string | null;
  authorName: string;
  authorRole: UserRole;
  body: string;
  isInternal: boolean;
  createdAt: Date | string;
}

export interface RawChatterAuditRecord {
  id: string | bigint | number;
  entityType: string;
  entityId: string | null;
  action: string;
  actorEmployeeId: string | null;
  actorNik: string | null;
  actorName: string | null;
  actorRole: string | null;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown> | null;
  createdAt: Date | string;
}

export type EntityAuthorizationTarget =
  | {
      entityType: "asset";
      id: string;
    }
  | {
      entityType: "asset_loan";
      id: string;
      employeeId: string;
      borrowerDepartmentId: string;
      borrowerManagerId: string | null;
    }
  | {
      entityType: "request";
      id: string;
      requesterId: string;
      departmentId: string;
      currentLeadId: string | null;
    }
  | {
      entityType: "ticket";
      id: string;
      reporterId: string;
      assigneeId: string | null;
      sourceDepartmentId: string;
      targetDepartmentId: string;
    }
  | {
      entityType: "employee";
      id: string;
      departmentId: string;
      managerId: string | null;
    };

export type ChatterActionResult<T = unknown> =
  | { ok: true; message?: string; data: T }
  | { ok: false; error: string };
