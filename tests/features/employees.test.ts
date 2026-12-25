import { describe, expect, it } from "vitest";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import {
  assertCanManageEmployeeRole,
  assertNotSelfLockout,
  evaluateOffboardingGuard,
  validateRehireEligibility,
  validateMasterCsvRows,
} from "@/features/employees/service";

const HR_ACTOR: ActiveEmployeeSession = {
  id: "emp-hr",
  authUserId: "auth-hr",
  nik: "HRG001",
  fullName: "Staf HR",
  email: "hr@serak.local",
  departmentId: "dept-hrga",
  managerId: null,
  role: "hr_ga",
  status: "active",
  mustChangePassword: false,
};

const ADMIN_ACTOR: ActiveEmployeeSession = {
  ...HR_ACTOR,
  id: "emp-adm",
  authUserId: "auth-adm",
  nik: "ADM001",
  role: "admin",
};

describe("features/employees", () => {
  it("prevents self-lockout and privilege escalation by hr_ga", () => {
    expect(() => assertNotSelfLockout(ADMIN_ACTOR, "emp-adm")).toThrow(
      ValidationError,
    );
    expect(() => assertNotSelfLockout(ADMIN_ACTOR, "emp-kry")).not.toThrow();

    // HR cannot assign or mutate admin accounts
    expect(() => assertCanManageEmployeeRole(HR_ACTOR, "admin")).toThrow(
      ForbiddenError,
    );
    expect(() => assertCanManageEmployeeRole(HR_ACTOR, "employee", "admin")).toThrow(
      ForbiddenError,
    );
    expect(() => assertCanManageEmployeeRole(HR_ACTOR, "lead", "hr_ga")).not.toThrow();

    // Admin can manage all roles
    expect(() => assertCanManageEmployeeRole(ADMIN_ACTOR, "admin", "admin")).not.toThrow();
  });

  it("enforces offboarding guard for active asset loans, reassign targets, and pending requests", () => {
    // Active asset loan blocks resigned / terminated
    expect(() =>
      evaluateOffboardingGuard(
        "emp-target",
        {
          activeAssetLoansCount: 1,
          pendingOwnRequestsCount: 0,
          pendingLeadApprovalsCount: 0,
          directSubordinatesCount: 0,
          assignedOpenTicketsCount: 0,
        },
        {
          targetStatus: "resigned",
          autoCancelPendingRequests: false,
          reassignToEmployeeId: null,
        },
      ),
    ).toThrow(ValidationError);

    // Freeze allows active asset loan warning? No block on frozen unless pending approver/tickets without reassign
    expect(() =>
      evaluateOffboardingGuard(
        "emp-target",
        {
          activeAssetLoansCount: 0,
          pendingOwnRequestsCount: 0,
          pendingLeadApprovalsCount: 2,
          directSubordinatesCount: 0,
          assignedOpenTicketsCount: 0,
        },
        {
          targetStatus: "resigned",
          autoCancelPendingRequests: false,
          reassignToEmployeeId: null,
        },
      ),
    ).toThrow(ValidationError);

    // Cannot reassign to self
    expect(() =>
      evaluateOffboardingGuard(
        "emp-target",
        {
          activeAssetLoansCount: 0,
          pendingOwnRequestsCount: 0,
          pendingLeadApprovalsCount: 1,
          directSubordinatesCount: 0,
          assignedOpenTicketsCount: 0,
        },
        {
          targetStatus: "terminated",
          autoCancelPendingRequests: false,
          reassignToEmployeeId: "emp-target",
        },
      ),
    ).toThrow(ValidationError);

    // Pending own requests require explicit autoCancelPendingRequests confirmation
    expect(() =>
      evaluateOffboardingGuard(
        "emp-target",
        {
          activeAssetLoansCount: 0,
          pendingOwnRequestsCount: 1,
          pendingLeadApprovalsCount: 0,
          directSubordinatesCount: 0,
          assignedOpenTicketsCount: 0,
        },
        {
          targetStatus: "resigned",
          autoCancelPendingRequests: false,
          reassignToEmployeeId: null,
        },
      ),
    ).toThrow(ValidationError);

    // Valid offboarding passes cleanly
    expect(() =>
      evaluateOffboardingGuard(
        "emp-target",
        {
          activeAssetLoansCount: 0,
          pendingOwnRequestsCount: 1,
          pendingLeadApprovalsCount: 2,
          directSubordinatesCount: 3,
          assignedOpenTicketsCount: 1,
        },
        {
          targetStatus: "resigned",
          autoCancelPendingRequests: true,
          reassignToEmployeeId: "emp-replacement",
        },
      ),
    ).not.toThrow();
  });

  it("requires override note when rehiring employee marked not_eligible", () => {
    expect(() =>
      validateRehireEligibility("not_eligible", ""),
    ).toThrow(ValidationError);

    expect(() =>
      validateRehireEligibility("not_eligible", "Disetujui Direktur Operasional"),
    ).not.toThrow();

    expect(() => validateRehireEligibility("eligible", "")).not.toThrow();
    expect(() => validateRehireEligibility("review", "")).not.toThrow();
  });

  it("validates master CSV rows per line number for departments and employees", () => {
    const deptPreview = validateMasterCsvRows(
      "departments",
      [
        "code,name,erp_department_id",
        "FIN,Finance & Accounting,ERP-FIN",
        ",Tanpa Kode,ERP-BAD",
      ].join("\n"),
      new Set(),
    );
    expect(deptPreview.validCount).toBe(1);
    expect(deptPreview.errors).toEqual([
      expect.objectContaining({ lineNumber: 3 }),
    ]);

    const empPreview = validateMasterCsvRows(
      "employees",
      [
        "nik,full_name,email,department_code,role,current_join_date,job_title",
        "KRY010,Siti Aminah,,WH,employee,2026-12-01,Operator Gudang",
        ",Tanpa NIK,a@b.com,WH,employee,2026-12-01,Staf",
        "KRY011,Budi,b@b.com,UNKNOWN,employee,2026-12-01,Staf",
        "KRY012,Tono,t@b.com,WH,superadmin,2026-13-40,Staf",
      ].join("\n"),
      new Set(["WH", "IT"]),
    );
    expect(empPreview.validCount).toBe(1);
    expect(empPreview.errors.map((e) => e.lineNumber)).toEqual([3, 4, 5]);
  });
});
