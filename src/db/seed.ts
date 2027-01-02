import "dotenv/config";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { and, asc, eq } from "drizzle-orm";
import { closeDb, getDb, type DbClient } from "@/db";
import {
  account,
  approvalRules,
  departments,
  employees,
  employmentHistories,
  leaveBalances,
  systemSettings,
  user,
} from "@/db/schema";
import {
  DEFAULT_APPROVAL_RULES,
  DEFAULT_ASSET_LOAN_POLICY,
  DEFAULT_HR_COMPENSATION_POLICY,
  DEFAULT_TICKET_SLA_HOURS,
  SEED_ACCOUNTS,
  SEED_DEPARTMENTS,
  SEED_SAMPLE_EMPLOYEES,
  SYSTEM_SETTING_KEYS,
  type EmploymentContractType,
} from "@/shared/constants/defaults";
import { DEFAULT_ENABLED_MODULES } from "@/features/feature-flags/helpers";
import { logAudit } from "@/shared/lib/audit";
import { toInternalAuthEmail } from "@/shared/lib/auth";
import { calculateAnnualLeaveEntitlement } from "@/shared/lib/hr-rules";
import { hashPassword, validatePasswordPolicy } from "@/shared/lib/password";

const DEFAULT_SEED_PASSWORD = "SerakInit2026!";

export interface SeedPayloadOptions {
  initialPassword?: string;
  currentYear?: number;
}

export interface SeedAccountPayload {
  nik: string;
  fullName: string;
  email: string | null;
  authEmail: string;
  username: string;
  displayUsername: string;
  departmentCode: string;
  role: "employee" | "lead" | "hr_ga" | "admin";
  isSystemOwner: boolean;
  contractType: EmploymentContractType;
  joinDate: string;
  jobTitle: string;
  managerNik: string | null;
  mustChangePassword: true;
}

export interface SeedPayload {
  initialPassword: string;
  currentYear: number;
  joinDate: string;
  departments: typeof SEED_DEPARTMENTS;
  systemSettings: Array<{
    key: string;
    valueJson: Record<string, unknown>;
    description: string;
  }>;
  approvalRules: typeof DEFAULT_APPROVAL_RULES;
  accounts: SeedAccountPayload[];
}

export interface SeedSummary {
  departmentsInserted: number;
  settingsInserted: number;
  approvalRulesInserted: number;
  accountsInserted: number;
}

export function buildSeedPayload(
  options: SeedPayloadOptions = {},
): SeedPayload {
  const initialPassword =
    options.initialPassword ??
    process.env.SEED_INITIAL_PASSWORD ??
    DEFAULT_SEED_PASSWORD;
  validatePasswordPolicy(initialPassword);

  const currentYear = options.currentYear ?? new Date().getUTCFullYear();
  const joinDate = `${currentYear}-01-01`;

  return {
    initialPassword,
    currentYear,
    joinDate,
    departments: SEED_DEPARTMENTS,
    systemSettings: [
      {
        key: SYSTEM_SETTING_KEYS.ASSET_LOAN_POLICY,
        valueJson: { ...DEFAULT_ASSET_LOAN_POLICY },
        description:
          "Kebijakan dinamis peminjaman aset (maks. hari, denda aktif, tarif harian default, grace period).",
      },
      {
        key: SYSTEM_SETTING_KEYS.TICKET_SLA_HOURS,
        valueJson: { ...DEFAULT_TICKET_SLA_HOURS },
        description: "Target SLA penyelesaian tiket antar divisi (dalam jam).",
      },
      {
        key: SYSTEM_SETTING_KEYS.HR_COMPENSATION_POLICY,
        valueJson: { ...DEFAULT_HR_COMPENSATION_POLICY },
        description:
          "Kebijakan HR Indonesia: syarat masa kerja cuti tahunan, tarif lembur per jam per jenis kontrak, dan aturan THR.",
      },
      {
        key: SYSTEM_SETTING_KEYS.ENABLED_MODULES,
        valueJson: { ...DEFAULT_ENABLED_MODULES },
        description:
          "Konfigurasi modul fitur global SERAK (Owner-only feature flags).",
      },
    ],
    approvalRules: DEFAULT_APPROVAL_RULES,
    accounts: [...SEED_ACCOUNTS, ...SEED_SAMPLE_EMPLOYEES].map((item) => ({
      nik: item.nik,
      fullName: item.fullName,
      email: item.email,
      authEmail: toInternalAuthEmail(item.nik, item.email),
      username: item.nik.toLowerCase(),
      displayUsername: item.nik,
      departmentCode: item.departmentCode,
      role: item.role,
      isSystemOwner: item.nik === "ADM001",
      contractType: item.contractType,
      joinDate: item.joinDate,
      jobTitle: item.jobTitle,
      managerNik: item.managerNik,
      mustChangePassword: true,
    })),
  };
}

export async function runSeed(dbClient?: DbClient): Promise<SeedSummary> {
  const db = dbClient ?? getDb();
  const payload = buildSeedPayload();
  const passwordHash = await hashPassword(payload.initialPassword);
  const todayIso = new Date().toISOString().slice(0, 10);

  const summary: SeedSummary = {
    departmentsInserted: 0,
    settingsInserted: 0,
    approvalRulesInserted: 0,
    accountsInserted: 0,
  };

  await db.transaction(async (tx) => {
    // 1. Seed departments (idempotent)
    for (const dept of payload.departments) {
      const inserted = await tx
        .insert(departments)
        .values({ code: dept.code, name: dept.name, isActive: true })
        .onConflictDoNothing()
        .returning({ id: departments.id });
      summary.departmentsInserted += inserted.length;
    }

    const deptRows = await tx
      .select({ id: departments.id, code: departments.code })
      .from(departments);
    const deptIdByCode = new Map(deptRows.map((row) => [row.code, row.id]));

    // 2. Seed system_settings (never overwrite admin-modified values)
    for (const setting of payload.systemSettings) {
      const inserted = await tx
        .insert(systemSettings)
        .values({
          key: setting.key,
          valueJson: setting.valueJson,
          description: setting.description,
        })
        .onConflictDoNothing()
        .returning({ key: systemSettings.key });
      summary.settingsInserted += inserted.length;
    }

    // 3. Seed approval_rules (never overwrite admin-modified rules)
    for (const rule of payload.approvalRules) {
      const escalationHours = Math.max(
        1,
        Math.min(720, Math.round(rule.escalateAfterMinutes / 60)),
      );
      const inserted = await tx
        .insert(approvalRules)
        .values({
          requestType: rule.requestType,
          warningAfterMinutes: rule.warningAfterMinutes,
          escalateAfterMinutes: rule.escalateAfterMinutes,
          escalationHours,
          isActive: true,
        })
        .onConflictDoNothing()
        .returning({ id: approvalRules.id });
      summary.approvalRulesInserted += inserted.length;
    }

    // 4. Seed starter + sample accounts (idempotent, single system owner lock)
    const employeeIdByNik = new Map<string, string>();
    const existingEmployees = await tx
      .select({
        id: employees.id,
        nik: employees.nik,
        isSystemOwner: employees.isSystemOwner,
      })
      .from(employees);
    let hasSystemOwner = false;
    for (const row of existingEmployees) {
      employeeIdByNik.set(row.nik, row.id);
      if (row.isSystemOwner) {
        hasSystemOwner = true;
      }
    }

    for (const starter of payload.accounts) {
      if (employeeIdByNik.has(starter.nik)) {
        continue;
      }

      const departmentId = deptIdByCode.get(starter.departmentCode);
      if (!departmentId) {
        throw new Error(`Departemen ${starter.departmentCode} tidak ditemukan`);
      }

      const managerId = starter.managerNik
        ? (employeeIdByNik.get(starter.managerNik) ?? null)
        : null;

      const assignAsOwner =
        !hasSystemOwner && starter.role === "admin" && starter.isSystemOwner;

      const authUserId = randomUUID();
      await tx.insert(user).values({
        id: authUserId,
        name: starter.fullName,
        email: starter.authEmail,
        emailVerified: true,
        username: starter.username,
        displayUsername: starter.displayUsername,
      });

      await tx.insert(account).values({
        id: randomUUID(),
        accountId: authUserId,
        providerId: "credential",
        userId: authUserId,
        password: passwordHash,
      });

      const [createdEmployee] = await tx
        .insert(employees)
        .values({
          authUserId,
          nik: starter.nik,
          fullName: starter.fullName,
          email: starter.email,
          departmentId,
          managerId,
          role: starter.role,
          isSystemOwner: assignAsOwner,
          status: "active",
          contractType: starter.contractType,
          mustChangePassword: true,
          currentJoinDate: starter.joinDate,
        })
        .returning({ id: employees.id });

      if (!createdEmployee) {
        throw new Error(`Gagal membuat data karyawan seed untuk ${starter.nik}`);
      }

      if (assignAsOwner) {
        hasSystemOwner = true;
      }

      employeeIdByNik.set(starter.nik, createdEmployee.id);
      summary.accountsInserted += 1;

      await tx
        .insert(employmentHistories)
        .values({
          employeeId: createdEmployee.id,
          periodNo: 1,
          departmentId,
          jobTitle: starter.jobTitle,
          joinDate: starter.joinDate,
        })
        .onConflictDoNothing();

      const leaveEntitlement = calculateAnnualLeaveEntitlement(
        starter.contractType,
        starter.joinDate,
        todayIso,
        DEFAULT_HR_COMPENSATION_POLICY,
      );

      await tx
        .insert(leaveBalances)
        .values({
          employeeId: createdEmployee.id,
          year: payload.currentYear,
          leaveType: "tahunan",
          quotaDays: leaveEntitlement.quotaDays.toFixed(2),
          usedDays: "0.00",
        })
        .onConflictDoNothing();
    }

    // Ensure manager link exists if accounts were partially seeded earlier
    for (const starter of payload.accounts) {
      if (!starter.managerNik) {
        continue;
      }
      const empId = employeeIdByNik.get(starter.nik);
      const mgrId = employeeIdByNik.get(starter.managerNik);
      if (empId && mgrId) {
        const [emp] = await tx
          .select({ managerId: employees.managerId })
          .from(employees)
          .where(eq(employees.id, empId))
          .limit(1);
        if (emp && !emp.managerId) {
          await tx
            .update(employees)
            .set({ managerId: mgrId })
            .where(eq(employees.id, empId));
        }
      }
    }

    // Fallback: jika database lama belum punya Owner Sistem, promosikan 1 admin aktif paling awal
    if (!hasSystemOwner) {
      const [earliestActiveAdmin] = await tx
        .select({ id: employees.id })
        .from(employees)
        .where(
          and(eq(employees.role, "admin"), eq(employees.status, "active")),
        )
        .orderBy(asc(employees.createdAt))
        .limit(1);

      if (earliestActiveAdmin) {
        await tx
          .update(employees)
          .set({ isSystemOwner: true, updatedAt: new Date() })
          .where(eq(employees.id, earliestActiveAdmin.id));
        hasSystemOwner = true;
      }
    }

    const totalInserted =
      summary.departmentsInserted +
      summary.settingsInserted +
      summary.approvalRulesInserted +
      summary.accountsInserted;

    if (totalInserted > 0) {
      await logAudit(
        {
          actorEmployeeId: employeeIdByNik.get("ADM001") ?? null,
          actorRole: "admin",
          action: "SYSTEM_INITIAL_SEED",
          entityType: "system",
          afterData: {
            departmentsInserted: summary.departmentsInserted,
            settingsInserted: summary.settingsInserted,
            approvalRulesInserted: summary.approvalRulesInserted,
            accountsInserted: summary.accountsInserted,
          },
        },
        tx,
      );
    }
  });

  return summary;
}

const isCliEntrypoint =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCliEntrypoint) {
  runSeed()
    .then((summary) => {
      console.log("Seed SERAK selesai:", summary);
    })
    .catch((error: unknown) => {
      console.error("Seed SERAK gagal:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeDb();
    });
}