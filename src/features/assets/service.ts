import { and, eq, ne, sql } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db";
import { assetCategories, assetLoans, assets } from "@/db/schema/assets";
import { departments, employees } from "@/db/schema/organization";
import { getGlobalAssetLoanPolicy } from "@/features/settings/queries";
import { resolveEffectiveAssetLoanPolicy } from "@/features/settings/service";
import type { EffectiveAssetLoanPolicy } from "@/features/settings/types";
import {
  approveLoanSchema,
  assignInventoryAssetSchema,
  borrowAssetSchema,
  cancelOrRejectLoanSchema,
  createAssetSchema,
  returnAssetSchema,
  updateAssetSchema,
} from "@/features/assets/schemas";
import type { AssetAllocationMode, AssetStatus } from "@/features/assets/types";
import { logAudit } from "@/shared/lib/audit";
import { ForbiddenError, ValidationError } from "@/shared/lib/errors";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import { nextDocNumber } from "@/shared/lib/sequences";

function assertAssetManager(actor: ActiveEmployeeSession): void {
  if (actor.role !== "admin" && actor.role !== "hr_ga") {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Hanya Admin IT atau HR/GA yang dapat mengelola master aset",
    );
  }
}

export function assertAssetBorrowable(asset: {
  allocationMode: AssetAllocationMode;
  status: AssetStatus;
}): void {
  if (asset.allocationMode === "inventaris") {
    throw new ValidationError(
      "Aset inventaris permanen tidak dapat diajukan pinjam melalui peminjaman pool",
    );
  }
  if (asset.status !== "tersedia") {
    throw new ValidationError(
      asset.status === "dipinjam"
        ? "Aset sedang dipinjam karyawan lain"
        : "Aset sedang dalam status rusak dan tidak dapat dipinjam",
    );
  }
}

function diffCalendarDays(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.floor((endUtc - startUtc) / (1000 * 60 * 60 * 24));
}

export function calculateLoanFine(
  dateDue: string,
  dateReturn: string,
  policy: EffectiveAssetLoanPolicy,
) {
  const rawOverdueDays = Math.max(0, diffCalendarDays(dateDue, dateReturn));
  const lateDays = Math.max(0, rawOverdueDays - policy.gracePeriodDays);
  const fineAmount = policy.fineEnabled ? lateDays * policy.dailyFine : 0;

  return {
    rawOverdueDays,
    lateDays,
    dailyFine: policy.dailyFine,
    fineAmount,
  };
}

async function autoCancelPendingDrafts(
  tx: DbOrTx,
  params: {
    assetId: string;
    excludeLoanId?: string;
    reason: string;
    actor: ActiveEmployeeSession;
  },
): Promise<number> {
  const conditions = [
    eq(assetLoans.assetId, params.assetId),
    eq(assetLoans.status, "draft"),
    ...(params.excludeLoanId
      ? [ne(assetLoans.id, params.excludeLoanId)]
      : []),
  ];

  const cancelled = await tx
    .update(assetLoans)
    .set({
      status: "dibatalkan",
      notes: sql`CASE WHEN ${assetLoans.notes} IS NULL OR ${assetLoans.notes} = '' THEN ${params.reason} ELSE ${assetLoans.notes} || ' | ' || ${params.reason} END`,
      updatedAt: new Date(),
    })
    .where(and(...conditions))
    .returning({ id: assetLoans.id, loanNo: assetLoans.loanNo });

  if (cancelled.length > 0) {
    await logAudit(
      {
        actorEmployeeId: params.actor.id,
        actorRole: params.actor.role,
        action: "ASSET_LOAN_AUTO_CANCEL_DRAFTS",
        entityType: "assets",
        entityId: params.assetId,
        afterData: {
          cancelledCount: cancelled.length,
          cancelledLoanNos: cancelled.map((c) => c.loanNo),
          reason: params.reason,
        },
      },
      tx,
    );
  }

  return cancelled.length;
}

export async function createAsset(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  assertAssetManager(actor);
  const parsed = createAssetSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data aset tidak valid",
    );
  }

  const db = getDb();
  const data = parsed.data;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: assets.id })
      .from(assets)
      .where(eq(assets.code, data.code))
      .limit(1);

    if (existing) {
      throw new ValidationError(`Kode aset ${data.code} sudah terdaftar`);
    }

    const isInventory = data.allocationMode === "inventaris";
    const assignedEmployeeId = isInventory
      ? (data.assignedEmployeeId ?? null)
      : null;
    const ownerDepartmentId =
      isInventory && !assignedEmployeeId
        ? (data.ownerDepartmentId ?? null)
        : null;
    const assignedAt =
      assignedEmployeeId || ownerDepartmentId ? new Date() : null;

    const [created] = await tx
      .insert(assets)
      .values({
        code: data.code,
        name: data.name,
        categoryId: data.categoryId ?? null,
        allocationMode: data.allocationMode,
        assignedEmployeeId,
        ownerDepartmentId,
        location: data.location ?? null,
        assignedAt,
        conditionNote: data.conditionNote ?? null,
        status: "tersedia",
      })
      .returning();

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "ASSET_CREATE",
        entityType: "assets",
        entityId: created.id,
        afterData: {
          code: created.code,
          name: created.name,
          categoryId: created.categoryId,
          allocationMode: created.allocationMode,
          assignedEmployeeId: created.assignedEmployeeId,
          ownerDepartmentId: created.ownerDepartmentId,
          location: created.location,
          status: created.status,
        },
      },
      tx,
    );

    return created;
  });
}

export async function updateAsset(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  assertAssetManager(actor);
  const parsed = updateAssetSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data pembaruan aset tidak valid",
    );
  }

  const db = getDb();
  const data = parsed.data;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(assets)
      .where(eq(assets.id, data.id))
      .for("update")
      .limit(1);

    if (!existing) {
      throw new ValidationError("Aset tidak ditemukan");
    }

    if (existing.status === "dipinjam" && data.status) {
      throw new ValidationError(
        "Status aset yang sedang dipinjam hanya bisa berubah lewat proses pengembalian",
      );
    }

    if (
      existing.status === "dipinjam" &&
      data.allocationMode === "inventaris"
    ) {
      throw new ValidationError(
        "Aset yang sedang dipinjam tidak dapat diubah ke mode inventaris permanen sebelum dikembalikan",
      );
    }

    const isInventory = data.allocationMode === "inventaris";
    const nextAssignedEmployeeId = isInventory
      ? (data.assignedEmployeeId ?? null)
      : null;
    const nextOwnerDepartmentId =
      isInventory && !nextAssignedEmployeeId
        ? (data.ownerDepartmentId ?? null)
        : null;
    const picChanged =
      nextAssignedEmployeeId !== existing.assignedEmployeeId ||
      nextOwnerDepartmentId !== existing.ownerDepartmentId;
    const nextAssignedAt = !isInventory
      ? null
      : !nextAssignedEmployeeId && !nextOwnerDepartmentId
        ? null
        : picChanged
          ? new Date()
          : (existing.assignedAt ?? new Date());

    const [updated] = await tx
      .update(assets)
      .set({
        code: data.code,
        name: data.name,
        categoryId: data.categoryId ?? null,
        allocationMode: data.allocationMode,
        assignedEmployeeId: nextAssignedEmployeeId,
        ownerDepartmentId: nextOwnerDepartmentId,
        location: data.location ?? null,
        assignedAt: nextAssignedAt,
        conditionNote: data.conditionNote ?? null,
        status:
          existing.status === "dipinjam"
            ? "dipinjam"
            : (data.status ?? existing.status),
        updatedAt: new Date(),
      })
      .where(eq(assets.id, data.id))
      .returning();

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "ASSET_UPDATE",
        entityType: "assets",
        entityId: updated.id,
        beforeData: {
          code: existing.code,
          name: existing.name,
          allocationMode: existing.allocationMode,
          assignedEmployeeId: existing.assignedEmployeeId,
          ownerDepartmentId: existing.ownerDepartmentId,
          location: existing.location,
          status: existing.status,
          conditionNote: existing.conditionNote,
        },
        afterData: {
          code: updated.code,
          name: updated.name,
          allocationMode: updated.allocationMode,
          assignedEmployeeId: updated.assignedEmployeeId,
          ownerDepartmentId: updated.ownerDepartmentId,
          location: updated.location,
          status: updated.status,
          conditionNote: updated.conditionNote,
        },
      },
      tx,
    );

    if (updated.status === "rusak" || updated.allocationMode === "inventaris") {
      await autoCancelPendingDrafts(tx, {
        assetId: updated.id,
        reason:
          updated.status === "rusak"
            ? "Dibatalkan otomatis: aset ditandai rusak oleh admin/HR"
            : "Dibatalkan otomatis: aset dialihkan ke inventaris permanen",
        actor,
      });
    }

    return updated;
  });
}

export async function assignInventoryAsset(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  assertAssetManager(actor);
  const parsed = assignInventoryAssetSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data serah terima inventaris tidak valid",
    );
  }

  const db = getDb();
  const data = parsed.data;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(assets)
      .where(eq(assets.id, data.assetId))
      .for("update")
      .limit(1);

    if (!existing) {
      throw new ValidationError("Aset tidak ditemukan");
    }

    if (existing.allocationMode !== "inventaris") {
      throw new ValidationError(
        "Serah terima PIC hanya berlaku untuk aset bermode Inventaris Permanen",
      );
    }

    let nextAssignedEmployeeId: string | null = null;
    let nextOwnerDepartmentId: string | null = null;

    if (data.picType === "employee" && data.assignedEmployeeId) {
      const [emp] = await tx
        .select({ id: employees.id, status: employees.status })
        .from(employees)
        .where(eq(employees.id, data.assignedEmployeeId))
        .limit(1);
      if (!emp || emp.status !== "active") {
        throw new ValidationError("Karyawan PIC harus berstatus aktif");
      }
      nextAssignedEmployeeId = emp.id;
    } else if (data.picType === "department" && data.ownerDepartmentId) {
      const [dept] = await tx
        .select({ id: departments.id, isActive: departments.isActive })
        .from(departments)
        .where(eq(departments.id, data.ownerDepartmentId))
        .limit(1);
      if (!dept || !dept.isActive) {
        throw new ValidationError("Divisi PIC tidak ditemukan atau nonaktif");
      }
      nextOwnerDepartmentId = dept.id;
    }

    const now = new Date();
    const nextAssignedAt =
      nextAssignedEmployeeId || nextOwnerDepartmentId ? now : null;

    const [updated] = await tx
      .update(assets)
      .set({
        assignedEmployeeId: nextAssignedEmployeeId,
        ownerDepartmentId: nextOwnerDepartmentId,
        location: data.location ?? null,
        assignedAt: nextAssignedAt,
        updatedAt: now,
      })
      .where(eq(assets.id, existing.id))
      .returning();

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action:
          data.picType === "unassigned"
            ? "ASSET_INVENTORY_PULL_TO_WAREHOUSE"
            : "ASSET_INVENTORY_ASSIGN",
        entityType: "assets",
        entityId: updated.id,
        beforeData: {
          assignedEmployeeId: existing.assignedEmployeeId,
          ownerDepartmentId: existing.ownerDepartmentId,
          location: existing.location,
        },
        afterData: {
          picType: data.picType,
          assignedEmployeeId: updated.assignedEmployeeId,
          ownerDepartmentId: updated.ownerDepartmentId,
          location: updated.location,
          note: data.note ?? null,
        },
      },
      tx,
    );

    return updated;
  });
}

export async function borrowAsset(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  const parsed = borrowAssetSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data peminjaman tidak valid",
    );
  }

  const db = getDb();
  const data = parsed.data;
  const globalPolicy = await getGlobalAssetLoanPolicy();

  return db.transaction(async (tx) => {
    const [asset] = await tx
      .select()
      .from(assets)
      .where(eq(assets.id, data.assetId))
      .limit(1);

    if (!asset) {
      throw new ValidationError("Aset tidak ditemukan");
    }

    assertAssetBorrowable(asset);

    const category = asset.categoryId
      ? ((
          await tx
            .select()
            .from(assetCategories)
            .where(eq(assetCategories.id, asset.categoryId))
            .limit(1)
        )[0] ?? null)
      : null;

    const effectivePolicy = resolveEffectiveAssetLoanPolicy(
      globalPolicy,
      category,
    );
    const requestedDays = diffCalendarDays(data.dateBorrow, data.dateDue);

    if (requestedDays > effectivePolicy.maxLoanDays) {
      throw new ValidationError(
        `Durasi pinjam maksimal untuk aset ini adalah ${effectivePolicy.maxLoanDays} hari`,
      );
    }

    const loanNo = await nextDocNumber("PINJ", { executor: tx });

    const [loan] = await tx
      .insert(assetLoans)
      .values({
        loanNo,
        employeeId: actor.id,
        assetId: asset.id,
        dateBorrow: data.dateBorrow,
        dateDue: data.dateDue,
        status: "draft",
        notes: data.notes ?? null,
        confirmedBy: null,
      })
      .returning();

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "ASSET_LOAN_DRAFT_CREATE",
        entityType: "asset_loans",
        entityId: loan.id,
        afterData: {
          loanNo: loan.loanNo,
          assetId: asset.id,
          assetCode: asset.code,
          dateBorrow: loan.dateBorrow,
          dateDue: loan.dateDue,
          status: "draft",
        },
      },
      tx,
    );

    return loan;
  });
}

export async function approveAssetLoan(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  if (
    actor.role !== "admin" &&
    actor.role !== "hr_ga" &&
    actor.role !== "lead"
  ) {
    throw new ForbiddenError(
      "FORBIDDEN",
      "Hanya Atasan, HR/GA, atau Admin yang dapat menyetujui peminjaman aset",
    );
  }

  const parsed = approveLoanSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "ID peminjaman tidak valid",
    );
  }

  const db = getDb();

  return db.transaction(async (tx) => {
    const [loan] = await tx
      .select()
      .from(assetLoans)
      .where(eq(assetLoans.id, parsed.data.loanId))
      .for("update")
      .limit(1);

    if (!loan) {
      throw new ValidationError("Pengajuan peminjaman tidak ditemukan");
    }
    if (loan.status !== "draft") {
      throw new ValidationError(
        "Hanya pengajuan berstatus draf yang dapat disetujui",
      );
    }

    const [asset] = await tx
      .select()
      .from(assets)
      .where(eq(assets.id, loan.assetId))
      .for("update")
      .limit(1);

    if (!asset) {
      throw new ValidationError("Aset tidak ditemukan");
    }
    assertAssetBorrowable(asset);

    const now = new Date();
    const [updatedLoan] = await tx
      .update(assetLoans)
      .set({
        status: "dipinjam",
        confirmedBy: actor.id,
        updatedAt: now,
      })
      .where(eq(assetLoans.id, loan.id))
      .returning();

    await tx
      .update(assets)
      .set({ status: "dipinjam", updatedAt: now })
      .where(eq(assets.id, asset.id));

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "ASSET_LOAN_APPROVE",
        entityType: "asset_loans",
        entityId: loan.id,
        beforeData: { loanStatus: "draft", assetStatus: asset.status },
        afterData: {
          loanNo: loan.loanNo,
          loanStatus: "dipinjam",
          assetStatus: "dipinjam",
          confirmedBy: actor.id,
        },
      },
      tx,
    );

    await autoCancelPendingDrafts(tx, {
      assetId: asset.id,
      excludeLoanId: loan.id,
      reason: `Dibatalkan otomatis: aset disetujui untuk peminjaman ${loan.loanNo}`,
      actor,
    });

    return updatedLoan;
  });
}

export async function cancelOrRejectAssetLoan(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  const parsed = cancelOrRejectLoanSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data pembatalan tidak valid",
    );
  }

  const db = getDb();

  return db.transaction(async (tx) => {
    const [loan] = await tx
      .select()
      .from(assetLoans)
      .where(eq(assetLoans.id, parsed.data.loanId))
      .for("update")
      .limit(1);

    if (!loan) {
      throw new ValidationError("Pengajuan peminjaman tidak ditemukan");
    }
    if (loan.status !== "draft") {
      throw new ValidationError(
        "Hanya pengajuan berstatus draf yang dapat dibatalkan/ditolak",
      );
    }

    const isApprover =
      actor.role === "admin" || actor.role === "hr_ga" || actor.role === "lead";
    if (!isApprover && loan.employeeId !== actor.id) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda tidak memiliki akses untuk membatalkan pengajuan ini",
      );
    }

    const reasonText = parsed.data.reason
      ? `${loan.notes ? `${loan.notes} | ` : ""}Alasan: ${parsed.data.reason}`
      : loan.notes;

    const [updatedLoan] = await tx
      .update(assetLoans)
      .set({
        status: "dibatalkan",
        notes: reasonText ?? null,
        updatedAt: new Date(),
      })
      .where(eq(assetLoans.id, loan.id))
      .returning();

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action:
          loan.employeeId === actor.id
            ? "ASSET_LOAN_CANCEL"
            : "ASSET_LOAN_REJECT",
        entityType: "asset_loans",
        entityId: loan.id,
        beforeData: { loanStatus: "draft" },
        afterData: {
          loanNo: loan.loanNo,
          loanStatus: "dibatalkan",
          reason: parsed.data.reason ?? null,
        },
      },
      tx,
    );

    return updatedLoan;
  });
}

export async function returnAsset(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
) {
  const parsed = returnAssetSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data pengembalian tidak valid",
    );
  }

  const db = getDb();
  const data = parsed.data;
  const globalPolicy = await getGlobalAssetLoanPolicy();

  return db.transaction(async (tx) => {
    const [loan] = await tx
      .select()
      .from(assetLoans)
      .where(eq(assetLoans.id, data.loanId))
      .for("update")
      .limit(1);

    if (!loan) {
      throw new ValidationError("Transaksi peminjaman tidak ditemukan");
    }

    if (loan.status !== "dipinjam" && loan.status !== "terlambat") {
      throw new ValidationError("Transaksi peminjaman ini sudah selesai");
    }

    const canReturn =
      loan.employeeId === actor.id ||
      actor.role === "hr_ga" ||
      actor.role === "admin";
    if (!canReturn) {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Anda tidak memiliki akses untuk mengembalikan pinjaman ini",
      );
    }

    const [asset] = await tx
      .select()
      .from(assets)
      .where(eq(assets.id, loan.assetId))
      .for("update")
      .limit(1);

    if (!asset) {
      throw new ValidationError("Data aset terkait tidak ditemukan");
    }

    const category = asset.categoryId
      ? ((
          await tx
            .select()
            .from(assetCategories)
            .where(eq(assetCategories.id, asset.categoryId))
            .limit(1)
        )[0] ?? null)
      : null;

    const effectivePolicy = resolveEffectiveAssetLoanPolicy(
      globalPolicy,
      category,
    );
    const fine = calculateLoanFine(
      loan.dateDue,
      data.dateReturn,
      effectivePolicy,
    );
    const now = new Date();

    const [updatedLoan] = await tx
      .update(assetLoans)
      .set({
        status: "dikembalikan",
        dateReturn: data.dateReturn,
        returnedAt: now,
        dailyFineSnapshot: fine.dailyFine.toFixed(2),
        lateDaysSnapshot: fine.lateDays,
        fineAmountSnapshot: fine.fineAmount.toFixed(2),
        returnedBy: actor.id,
        updatedAt: now,
      })
      .where(eq(assetLoans.id, loan.id))
      .returning();

    const nextAssetStatus = data.markAsDamaged ? "rusak" : "tersedia";
    await tx
      .update(assets)
      .set({
        status: nextAssetStatus,
        conditionNote: data.markAsDamaged
          ? (data.conditionNote ?? asset.conditionNote)
          : asset.conditionNote,
        updatedAt: now,
      })
      .where(eq(assets.id, asset.id));

    await logAudit(
      {
        actorEmployeeId: actor.id,
        actorRole: actor.role,
        action: "ASSET_LOAN_RETURN",
        entityType: "asset_loans",
        entityId: loan.id,
        beforeData: { loanStatus: loan.status, assetStatus: asset.status },
        afterData: {
          loanNo: loan.loanNo,
          loanStatus: "dikembalikan",
          assetStatus: nextAssetStatus,
          dateReturn: data.dateReturn,
          returnedAt: now.toISOString(),
          lateDaysSnapshot: fine.lateDays,
          fineAmountSnapshot: fine.fineAmount,
        },
      },
      tx,
    );

    if (data.markAsDamaged) {
      await autoCancelPendingDrafts(tx, {
        assetId: asset.id,
        reason: "Dibatalkan otomatis: aset dikembalikan dalam kondisi rusak",
        actor,
      });
    }

    return updatedLoan;
  });
}