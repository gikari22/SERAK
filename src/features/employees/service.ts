import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import {
  account,
  assets,
  departments,
  employees,
  employmentHistories,
  leaveBalances,
  requests,
  tickets,
  user,
} from "@/db/schema";
import type { RehireStatus, UserRole } from "@/shared/constants/roles";
import { logAudit } from "@/shared/lib/audit";
import { toInternalAuthEmail } from "@/shared/lib/auth";
import { parseCsvRecords, serializeCsv } from "@/shared/lib/csv";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/shared/lib/errors";
import { hashPassword } from "@/shared/lib/password";
import {
  revokeEmployeeSessions,
  type ActiveEmployeeSession,
} from "@/shared/lib/rbac";
import {
  getOffboardingWorkloadSummary,
  listActiveDepartments,
  listEmployees,
} from "@/features/employees/queries";
import { revokeEmployeeSubscriptionSeatsInTx } from "@/features/subscriptions/service";
import {
  createEmployeeSchema,
  csvDepartmentRowSchema,
  csvEmployeeRowSchema,
  offboardingSchema,
  rehireSchema,
  resetPasswordSchema,
  updateEmployeeSchema,
} from "@/features/employees/schemas";
import type {
  CsvImportRowError,
  CsvPreviewResult,
  EmployeeFilterInput,
  OffboardingWorkloadSummary,
} from "@/features/employees/types";

export function assertNotSelfLockout(
  actor: ActiveEmployeeSession,
  targetEmployeeId: string,
): void {
  if (actor.id === targetEmployeeId) {
    throw new ValidationError(
      "Anda tidak dapat membekukan atau menonaktifkan akun Anda sendiri",
    );
  }
}

export function assertCanManageEmployeeRole(
  actor: ActiveEmployeeSession,
  nextRole: UserRole,
  currentTargetRole?: UserRole,
): void {
  if (actor.role === "admin") {
    return;
  }
  if (actor.role !== "hr_ga") {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Hanya HR/GA atau Admin yang dapat mengelola data karyawan",
    );
  }
  if (currentTargetRole === "admin" || nextRole === "admin") {
    throw new ForbiddenError(
      "FORBIDDEN",
      "HR/GA tidak dapat membuat, mengubah, atau mereset akun ber-role Admin IT",
    );
  }
}

export function evaluateOffboardingGuard(
  targetEmployeeId: string,
  workload: OffboardingWorkloadSummary,
  decision: {
    targetStatus: "frozen" | "resigned" | "terminated";
    autoCancelPendingRequests: boolean;
    reassignToEmployeeId: string | null;
  },
): void {
  if (
    (decision.targetStatus === "resigned" ||
      decision.targetStatus === "terminated") &&
    workload.activeAssetLoansCount > 0
  ) {
    throw new ValidationError(
      `Karyawan masih memiliki ${workload.activeAssetLoansCount} peminjaman aset aktif/terlambat. Selesaikan pengembalian terlebih dahulu.`,
    );
  }

  const requiresReassign =
    workload.pendingLeadApprovalsCount > 0 ||
    workload.directSubordinatesCount > 0 ||
    workload.assignedOpenTicketsCount > 0;

  if (requiresReassign) {
    if (!decision.reassignToEmployeeId) {
      throw new ValidationError(
        "Karyawan masih memiliki antrean approval, bawahan aktif, atau tiket terbuka. Pilih karyawan pengganti.",
      );
    }
    if (decision.reassignToEmployeeId === targetEmployeeId) {
      throw new ValidationError(
        "Karyawan pengganti tidak boleh sama dengan karyawan yang dinonaktifkan",
      );
    }
  }

  if (
    workload.pendingOwnRequestsCount > 0 &&
    !decision.autoCancelPendingRequests
  ) {
    throw new ValidationError(
      `Karyawan memiliki ${workload.pendingOwnRequestsCount} pengajuan aktif. Centang konfirmasi auto-cancel untuk melanjutkan.`,
    );
  }
}

export function validateRehireEligibility(
  previousRehireStatus: RehireStatus | null,
  overrideNote: string,
): void {
  if (previousRehireStatus === "not_eligible" && !overrideNote.trim()) {
    throw new ValidationError(
      "Status sebelumnya 'Tidak Direkomendasikan (Not Eligible)'. Wajib isi catatan persetujuan override untuk rehire.",
    );
  }
}

export function validateMasterCsvRows(
  kind: "departments" | "employees",
  csvText: string,
  knownDepartmentCodes: ReadonlySet<string>,
): CsvPreviewResult {
  const parsed = parseCsvRecords(csvText);
  const errors: CsvImportRowError[] = [];
  const sampleRows: Array<Record<string, string>> = [];
  let validCount = 0;

  const seenKeys = new Set<string>();

  for (const row of parsed.rows) {
    if (kind === "departments") {
      const check = csvDepartmentRowSchema.safeParse(row.values);
      if (!check.success) {
        errors.push({
          lineNumber: row.lineNumber,
          identifier: row.values.code || "-",
          message: check.error.issues[0]?.message ?? "Baris tidak valid",
        });
        continue;
      }
      if (seenKeys.has(check.data.code)) {
        errors.push({
          lineNumber: row.lineNumber,
          identifier: check.data.code,
          message: `Kode departemen duplikat di file CSV: ${check.data.code}`,
        });
        continue;
      }
      seenKeys.add(check.data.code);
      validCount += 1;
      if (sampleRows.length < 5) {
        sampleRows.push({
          code: check.data.code,
          name: check.data.name,
          erp_department_id: check.data.erp_department_id ?? "-",
        });
      }
      continue;
    }

    const check = csvEmployeeRowSchema.safeParse(row.values);
    if (!check.success) {
      errors.push({
        lineNumber: row.lineNumber,
        identifier: row.values.nik || "-",
        message: check.error.issues[0]?.message ?? "Baris tidak valid",
      });
      continue;
    }
    if (!knownDepartmentCodes.has(check.data.department_code)) {
      errors.push({
        lineNumber: row.lineNumber,
        identifier: check.data.nik,
        message: `Kode departemen "${check.data.department_code}" tidak ditemukan di master`,
      });
      continue;
    }
    if (seenKeys.has(check.data.nik)) {
      errors.push({
        lineNumber: row.lineNumber,
        identifier: check.data.nik,
        message: `NIK duplikat di file CSV: ${check.data.nik}`,
      });
      continue;
    }
    seenKeys.add(check.data.nik);
    validCount += 1;
    if (sampleRows.length < 5) {
      sampleRows.push({
        nik: check.data.nik,
        full_name: check.data.full_name,
        department_code: check.data.department_code,
        role: check.data.role,
        current_join_date: check.data.current_join_date,
      });
    }
  }

  return {
    kind,
    totalRows: parsed.rows.length,
    validCount,
    errors,
    sampleRows,
  };
}

export async function createEmployee(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  const parsed = createEmployeeSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data karyawan tidak valid",
    );
  }
  const data = parsed.data;
  assertCanManageEmployeeRole(actor, data.role);

  const passwordHash = await hashPassword(data.initialPassword);
  const authEmail = toInternalAuthEmail(data.nik, data.email);
  const currentYear = Number(data.currentJoinDate.slice(0, 4));

  return getDb().transaction(async (tx) => {
    const authUserId = randomUUID();
    await tx.insert(user).values({
      id: authUserId,
      name: data.fullName,
      email: authEmail,
      emailVerified: true,
      username: data.nik.toLowerCase(),
      displayUsername: data.nik,
    });

    await tx.insert(account).values({
      id: randomUUID(),
      accountId: authUserId,
      providerId: "credential",
      userId: authUserId,
      password: passwordHash,
    });

    const [created] = await tx
      .insert(employees)
      .values({
        authUserId,
        nik: data.nik,
        erpEmployeeId: data.erpEmployeeId,
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        departmentId: data.departmentId,
        managerId: data.managerId,
        role: data.role,
        contractType: data.contractType,
        status: "active",
        mustChangePassword: true,
        currentJoinDate: data.currentJoinDate,
      })
      .returning();

    await tx.insert(employmentHistories).values({
      employeeId: created.id,
      periodNo: 1,
      departmentId: data.departmentId,
      jobTitle: data.jobTitle,
      joinDate: data.currentJoinDate,
      recordedBy: actor.id,
    });

    await tx
      .insert(leaveBalances)
      .values({
        employeeId: created.id,
        year: currentYear,
        leaveType: "tahunan",
        quotaDays: "12.00",
        usedDays: "0.00",
      })
      .onConflictDoNothing();

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "EMPLOYEE_CREATE",
        entityType: "employees",
        entityId: created.id,
        afterData: {
          nik: created.nik,
          fullName: created.fullName,
          departmentId: created.departmentId,
          role: created.role,
          contractType: created.contractType,
          status: created.status,
        },
      },
      tx,
    );

    return created;
  });
}

export async function updateEmployee(
  actor: ActiveEmployeeSession,
  employeeId: string,
  rawInput: unknown,
) {
  const parsed = updateEmployeeSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data perubahan karyawan tidak valid",
    );
  }
  const data = parsed.data;
  if (data.managerId === employeeId) {
    throw new ValidationError("Karyawan tidak boleh menjadi atasannya sendiri");
  }

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(employees)
      .where(eq(employees.id, employeeId))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Karyawan tidak ditemukan");
    }

    assertCanManageEmployeeRole(actor, data.role, existing.role);

    if (existing.isSystemOwner && data.role !== "admin") {
      throw new ValidationError(
        "Role Owner Sistem tidak dapat diturunkan dari Admin IT",
      );
    }

    if (actor.id === employeeId && data.role !== existing.role) {
      throw new ValidationError(
        "Anda tidak dapat mengubah role akun Anda sendiri",
      );
    }

    const [updated] = await tx
      .update(employees)
      .set({
        erpEmployeeId: data.erpEmployeeId,
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        departmentId: data.departmentId,
        managerId: data.managerId,
        role: data.role,
        contractType: data.contractType ?? existing.contractType,
        hrNotes: data.hrNotes,
        updatedAt: new Date(),
      })
      .where(eq(employees.id, employeeId))
      .returning();

    await tx
      .update(user)
      .set({
        name: data.fullName,
        email: toInternalAuthEmail(existing.nik, data.email),
        updatedAt: new Date(),
      })
      .where(eq(user.id, existing.authUserId));

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "EMPLOYEE_UPDATE",
        entityType: "employees",
        entityId: employeeId,
        beforeData: {
          fullName: existing.fullName,
          email: existing.email,
          departmentId: existing.departmentId,
          managerId: existing.managerId,
          role: existing.role,
          contractType: existing.contractType,
        },
        afterData: {
          fullName: updated.fullName,
          email: updated.email,
          departmentId: updated.departmentId,
          managerId: updated.managerId,
          role: updated.role,
          contractType: updated.contractType,
        },
      },
      tx,
    );

    return updated;
  });
}

export async function resetEmployeePassword(
  actor: ActiveEmployeeSession,
  employeeId: string,
  rawInput: unknown,
) {
  const parsed = resetPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Password sementara tidak valid",
    );
  }
  const newHash = await hashPassword(parsed.data.newTemporaryPassword);

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(employees)
      .where(eq(employees.id, employeeId))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Karyawan tidak ditemukan");
    }

    if (existing.isSystemOwner && actor.id !== existing.id) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Password akun Owner Sistem hanya dapat direset oleh Owner Sistem sendiri",
      );
    }

    assertCanManageEmployeeRole(actor, existing.role, existing.role);

    await tx
      .update(account)
      .set({ password: newHash, updatedAt: new Date() })
      .where(
        and(
          eq(account.userId, existing.authUserId),
          eq(account.providerId, "credential"),
        ),
      );

    await tx
      .update(employees)
      .set({ mustChangePassword: true, updatedAt: new Date() })
      .where(eq(employees.id, employeeId));

    const revokedCount = await revokeEmployeeSessions(existing.authUserId, tx);

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "EMPLOYEE_PASSWORD_RESET",
        entityType: "employees",
        entityId: employeeId,
        afterData: {
          nik: existing.nik,
          mustChangePassword: true,
          sessionsRevoked: revokedCount,
        },
      },
      tx,
    );
  });
}

export async function changeEmployeeLifecycleStatus(
  actor: ActiveEmployeeSession,
  employeeId: string,
  rawInput: unknown,
) {
  assertNotSelfLockout(actor, employeeId);
  const parsed = offboardingSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data perubahan status tidak valid",
    );
  }
  const data = parsed.data;
  const workload = await getOffboardingWorkloadSummary(employeeId);

  evaluateOffboardingGuard(employeeId, workload, {
    targetStatus: data.targetStatus,
    autoCancelPendingRequests: data.autoCancelPendingRequests,
    reassignToEmployeeId: data.reassignToEmployeeId,
  });

  const effectiveDate = data.exitDate ?? new Date().toISOString().slice(0, 10);

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(employees)
      .where(eq(employees.id, employeeId))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Karyawan tidak ditemukan");
    }

    if (existing.isSystemOwner) {
      throw new ValidationError(
        "Akun Owner Sistem tidak dapat dibekukan atau dinonaktifkan",
      );
    }

    assertCanManageEmployeeRole(actor, existing.role, existing.role);

    if (data.reassignToEmployeeId) {
      const [replacement] = await tx
        .select({ id: employees.id, status: employees.status })
        .from(employees)
        .where(eq(employees.id, data.reassignToEmployeeId))
        .limit(1);

      if (!replacement || replacement.status !== "active") {
        throw new ValidationError(
          "Karyawan pengganti harus berstatus aktif",
        );
      }

      await tx
        .update(requests)
        .set({ currentLeadId: replacement.id, updatedAt: new Date() })
        .where(
          and(
            eq(requests.currentLeadId, employeeId),
            eq(requests.status, "waiting_lead"),
          ),
        );

      await tx
        .update(employees)
        .set({ managerId: replacement.id, updatedAt: new Date() })
        .where(
          and(
            eq(employees.managerId, employeeId),
            eq(employees.status, "active"),
          ),
        );

      await tx
        .update(tickets)
        .set({ assigneeId: replacement.id, updatedAt: new Date() })
        .where(
          and(
            eq(tickets.assigneeId, employeeId),
            inArray(tickets.status, ["open", "in_progress", "waiting"]),
          ),
        );
    }

    if (data.autoCancelPendingRequests && workload.pendingOwnRequestsCount > 0) {
      await tx
        .update(requests)
        .set({
          status: "cancelled",
          rejectReason: `Dibatalkan otomatis karena perubahan status karyawan (${data.targetStatus})`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(requests.requesterId, employeeId),
            inArray(requests.status, ["draft", "waiting_lead", "pending_hr"]),
          ),
        );
    }

    const isExit =
      data.targetStatus === "resigned" || data.targetStatus === "terminated";

    let pulledInventoryAssetCodes: string[] = [];
    if (isExit && data.pullPermanentInventoryToWarehouse) {
      const now = new Date();
      const pulledAssets = await tx
        .update(assets)
        .set({
          assignedEmployeeId: null,
          assignedAt: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(assets.allocationMode, "inventaris"),
            eq(assets.assignedEmployeeId, employeeId),
          ),
        )
        .returning({
          id: assets.id,
          code: assets.code,
          location: assets.location,
        });

      pulledInventoryAssetCodes = pulledAssets.map((a) => a.code);

      for (const pulled of pulledAssets) {
        await logAudit(
          {
            actorEmployeeId: actor.id,
            actorRole: actor.role,
            action: "ASSET_INVENTORY_PULL_OFFBOARDING",
            entityType: "assets",
            entityId: pulled.id,
            beforeData: {
              assignedEmployeeId: employeeId,
              location: pulled.location,
            },
            afterData: {
              assignedEmployeeId: null,
              assignedAt: null,
              reason: `Ditarik ke gudang saat offboarding karyawan (${data.targetStatus})`,
            },
          },
          tx,
        );
      }
    }

    let revokedSubscriptionSeatCount = 0;
    if (isExit && data.revokeActiveSubscriptionSeats) {
      const revokedRes = await revokeEmployeeSubscriptionSeatsInTx(
        tx,
        actor,
        employeeId,
        `Dicabut otomatis saat offboarding karyawan (${data.targetStatus})`,
      );
      revokedSubscriptionSeatCount = revokedRes.revokedCount;
    }

    await tx
      .update(employees)
      .set({
        status: data.targetStatus,
        exitDate: isExit ? effectiveDate : existing.exitDate,
        exitReason: data.exitReason,
        rehireEligible: isExit
          ? (data.rehireEligible ?? "review")
          : existing.rehireEligible,
        hrNotes: data.hrNotes ?? existing.hrNotes,
        updatedAt: new Date(),
      })
      .where(eq(employees.id, employeeId));

    if (isExit) {
      await tx
        .update(employmentHistories)
        .set({
          endDate: effectiveDate,
          exitType: data.targetStatus,
          exitReason: data.exitReason,
          rehireEligible: data.rehireEligible ?? "review",
        })
        .where(
          and(
            eq(employmentHistories.employeeId, employeeId),
            isNull(employmentHistories.endDate),
          ),
        );
    }

    const revokedCount = await revokeEmployeeSessions(existing.authUserId, tx);

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action:
          data.targetStatus === "frozen"
            ? "EMPLOYEE_FREEZE"
            : "EMPLOYEE_OFFBOARD",
        entityType: "employees",
        entityId: employeeId,
        beforeData: { status: existing.status },
        afterData: {
          status: data.targetStatus,
          exitDate: isExit ? effectiveDate : null,
          exitReason: data.exitReason,
          rehireEligible: isExit ? (data.rehireEligible ?? "review") : null,
          reassignedTo: data.reassignToEmployeeId,
          autoCancelledRequests: data.autoCancelPendingRequests,
          pullPermanentInventoryToWarehouse:
            isExit && data.pullPermanentInventoryToWarehouse,
          pulledInventoryAssetCodes,
          revokeActiveSubscriptionSeats:
            isExit && data.revokeActiveSubscriptionSeats,
          revokedSubscriptionSeatCount,
          sessionsRevoked: revokedCount,
        },
      },
      tx,
    );
  });
}

export async function reactivateOrRehireEmployee(
  actor: ActiveEmployeeSession,
  employeeId: string,
  rawInput: unknown,
) {
  const parsed = rehireSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data aktivasi kembali tidak valid",
    );
  }
  const data = parsed.data;
  const tempPasswordHash = data.newTemporaryPassword
    ? await hashPassword(data.newTemporaryPassword)
    : null;

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(employees)
      .where(eq(employees.id, employeeId))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Karyawan tidak ditemukan");
    }
    if (existing.status === "active") {
      throw new ValidationError("Karyawan sudah berstatus aktif");
    }
    assertCanManageEmployeeRole(actor, existing.role, existing.role);

    const isRehire =
      existing.status === "resigned" || existing.status === "terminated";

    if (isRehire) {
      validateRehireEligibility(
        existing.rehireEligible,
        data.overrideNotEligibleNote,
      );

      const [latestHistory] = await tx
        .select({ periodNo: employmentHistories.periodNo })
        .from(employmentHistories)
        .where(eq(employmentHistories.employeeId, employeeId))
        .orderBy(desc(employmentHistories.periodNo))
        .limit(1);

      const nextPeriodNo = (latestHistory?.periodNo ?? 0) + 1;

      await tx.insert(employmentHistories).values({
        employeeId,
        periodNo: nextPeriodNo,
        departmentId: data.departmentId,
        jobTitle: data.jobTitle,
        joinDate: data.joinDate,
        recordedBy: actor.id,
      });

      const rehireYear = Number(data.joinDate.slice(0, 4));
      await tx
        .insert(leaveBalances)
        .values({
          employeeId,
          year: rehireYear,
          leaveType: "tahunan",
          quotaDays: "12.00",
          usedDays: "0.00",
        })
        .onConflictDoNothing();
    }

    if (tempPasswordHash) {
      await tx
        .update(account)
        .set({ password: tempPasswordHash, updatedAt: new Date() })
        .where(
          and(
            eq(account.userId, existing.authUserId),
            eq(account.providerId, "credential"),
          ),
        );
    }

    await tx
      .update(employees)
      .set({
        status: "active",
        departmentId: data.departmentId,
        currentJoinDate: isRehire ? data.joinDate : existing.currentJoinDate,
        exitDate: null,
        mustChangePassword: true,
        updatedAt: new Date(),
      })
      .where(eq(employees.id, employeeId));

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: isRehire ? "EMPLOYEE_REHIRE" : "EMPLOYEE_UNFREEZE",
        entityType: "employees",
        entityId: employeeId,
        beforeData: {
          status: existing.status,
          rehireEligible: existing.rehireEligible,
        },
        afterData: {
          status: "active",
          departmentId: data.departmentId,
          joinDate: isRehire ? data.joinDate : existing.currentJoinDate,
          overrideNotEligibleNote: data.overrideNotEligibleNote || null,
        },
      },
      tx,
    );
  });
}

export async function previewMasterCsvImport(
  kind: "departments" | "employees",
  csvText: string,
): Promise<CsvPreviewResult> {
  const deptRows = await listActiveDepartments();
  const knownCodes = new Set(deptRows.map((d) => d.code.toUpperCase()));
  return validateMasterCsvRows(kind, csvText, knownCodes);
}

export async function commitMasterCsvImport(
  actor: ActiveEmployeeSession,
  kind: "departments" | "employees",
  csvText: string,
  defaultTempPassword: string = "SerakInit2026!",
) {
  const preview = await previewMasterCsvImport(kind, csvText);
  if (preview.totalRows === 0) {
    throw new ValidationError("File CSV kosong atau tidak memiliki baris data");
  }
  if (preview.errors.length > 0) {
    throw new ValidationError(
      `Import dibatalkan: ditemukan ${preview.errors.length} baris bermasalah. Perbaiki dulu sesuai laporan preview.`,
    );
  }

  const parsed = parseCsvRecords(csvText);

  if (kind === "departments") {
    return getDb().transaction(async (tx) => {
      let imported = 0;
      for (const row of parsed.rows) {
        const data = csvDepartmentRowSchema.parse(row.values);
        await tx
          .insert(departments)
          .values({
            code: data.code,
            name: data.name,
            erpDepartmentId: data.erp_department_id,
            isActive: true,
          })
          .onConflictDoUpdate({
            target: departments.code,
            set: {
              name: data.name,
              erpDepartmentId: data.erp_department_id,
              updatedAt: new Date(),
            },
          });
        imported += 1;
      }

      await logAudit(
        {
          actorEmployeeId: actor.id,
          actorRole: actor.role,
          action: "CSV_IMPORT_DEPARTMENTS",
          entityType: "departments",
          afterData: { importedRows: imported },
        },
        tx,
      );

      return { imported };
    });
  }

  const tempHash = await hashPassword(defaultTempPassword);

  return getDb().transaction(async (tx) => {
    const deptRows = await tx
      .select({ id: departments.id, code: departments.code })
      .from(departments);
    const deptMap = new Map(deptRows.map((d) => [d.code.toUpperCase(), d.id]));

    let imported = 0;
    for (const row of parsed.rows) {
      const data = csvEmployeeRowSchema.parse(row.values);
      assertCanManageEmployeeRole(actor, data.role);

      const departmentId = deptMap.get(data.department_code);
      if (!departmentId) {
        throw new ValidationError(
          `Kode departemen "${data.department_code}" tidak ditemukan`,
        );
      }

      const [existing] = await tx
        .select()
        .from(employees)
        .where(eq(employees.nik, data.nik))
        .limit(1);

      if (existing) {
        assertCanManageEmployeeRole(actor, data.role, existing.role);
        await tx
          .update(employees)
          .set({
            fullName: data.full_name,
            email: data.email,
            phone: data.phone,
            departmentId,
            erpEmployeeId: data.erp_employee_id,
            role: data.role,
            updatedAt: new Date(),
          })
          .where(eq(employees.id, existing.id));
      } else {
        const authUserId = randomUUID();
        await tx.insert(user).values({
          id: authUserId,
          name: data.full_name,
          email: toInternalAuthEmail(data.nik, data.email),
          emailVerified: true,
          username: data.nik.toLowerCase(),
          displayUsername: data.nik,
        });
        await tx.insert(account).values({
          id: randomUUID(),
          accountId: authUserId,
          providerId: "credential",
          userId: authUserId,
          password: tempHash,
        });
        const [created] = await tx
          .insert(employees)
          .values({
            authUserId,
            nik: data.nik,
            fullName: data.full_name,
            email: data.email,
            phone: data.phone,
            departmentId,
            erpEmployeeId: data.erp_employee_id,
            role: data.role,
            status: "active",
            mustChangePassword: true,
            currentJoinDate: data.current_join_date,
          })
          .returning({ id: employees.id });

        await tx.insert(employmentHistories).values({
          employeeId: created.id,
          periodNo: 1,
          departmentId,
          jobTitle: data.job_title,
          joinDate: data.current_join_date,
          recordedBy: actor.id,
        });
      }

      imported += 1;
    }

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "CSV_IMPORT_EMPLOYEES",
        entityType: "employees",
        afterData: { importedRows: imported },
      },
      tx,
    );

    return { imported };
  });
}

export async function exportMasterCsv(
  actor: ActiveEmployeeSession,
  kind: "departments" | "employees",
  filters: EmployeeFilterInput = {},
): Promise<{ fileName: string; csvContent: string; rowCount: number }> {
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (kind === "departments") {
    const rows = await listActiveDepartments();
    const csvContent = serializeCsv(
      ["code", "name"],
      rows.map((r) => ({ code: r.code, name: r.name })),
    );
    await logAudit({
      actorEmployeeId: actor.id,
      actorRole: actor.role,
      action: "CSV_EXPORT_DEPARTMENTS",
      entityType: "departments",
      afterData: { rowCount: rows.length },
    });
    return {
      fileName: `serak-departments-${dateStamp}.csv`,
      csvContent,
      rowCount: rows.length,
    };
  }

  const rows = await listEmployees(filters);
  const csvContent = serializeCsv(
    [
      "nik",
      "full_name",
      "email",
      "phone",
      "department_code",
      "department_name",
      "role",
      "status",
      "current_join_date",
      "exit_date",
      "rehire_eligible",
    ],
    rows.map((r) => ({
      nik: r.nik,
      full_name: r.fullName,
      email: r.email ?? "",
      phone: r.phone ?? "",
      department_code: r.departmentCode,
      department_name: r.departmentName,
      role: r.role,
      status: r.status,
      current_join_date: r.currentJoinDate,
      exit_date: r.exitDate ?? "",
      rehire_eligible: r.rehireEligible ?? "",
    })),
  );

  await logAudit({
    actorEmployeeId: actor.id,
    actorRole: actor.role,
    action: "CSV_EXPORT_EMPLOYEES",
    entityType: "employees",
    afterData: {
      filters,
      rowCount: rows.length,
    },
  });

  return {
    fileName: `serak-employees-${dateStamp}.csv`,
    csvContent,
    rowCount: rows.length,
  };
}
