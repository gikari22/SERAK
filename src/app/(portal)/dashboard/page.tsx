import Link from "next/link";
import { and, desc, eq, gte, isNull, lte, or } from "drizzle-orm";
import {
  GearSix,
  Key,
  Megaphone,
  Package,
  UsersThree,
} from "@phosphor-icons/react/ssr";
import { getDb } from "@/db";
import {
  announcements,
  departments,
  employees,
  leaveBalances,
} from "@/db/schema";
import { formatDateWib, ROLE_LABELS } from "@/shared/lib/format";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  StatusBadge,
} from "@/shared/ui";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const actor = await requireActiveEmployee();
  const db = getDb();
  const currentYear = new Date().getUTCFullYear();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [departmentRow] = await db
    .select({ name: departments.name, code: departments.code })
    .from(departments)
    .where(eq(departments.id, actor.departmentId))
    .limit(1);

  const managerRow = actor.managerId
    ? (
        await db
          .select({ fullName: employees.fullName, nik: employees.nik })
          .from(employees)
          .where(eq(employees.id, actor.managerId))
          .limit(1)
      )[0] ?? null
    : null;

  const [leaveBalanceRow] = await db
    .select({
      quotaDays: leaveBalances.quotaDays,
      usedDays: leaveBalances.usedDays,
    })
    .from(leaveBalances)
    .where(
      and(
        eq(leaveBalances.employeeId, actor.id),
        eq(leaveBalances.year, currentYear),
        eq(leaveBalances.leaveType, "tahunan"),
      ),
    )
    .limit(1);

  const activeAnnouncements = await db
    .select({
      id: announcements.id,
      title: announcements.title,
      content: announcements.content,
      startDate: announcements.startDate,
      endDate: announcements.endDate,
    })
    .from(announcements)
    .where(
      and(
        lte(announcements.startDate, todayIso),
        gte(announcements.endDate, todayIso),
        or(
          isNull(announcements.targetDepartmentId),
          eq(announcements.targetDepartmentId, actor.departmentId),
        ),
      ),
    )
    .orderBy(desc(announcements.startDate))
    .limit(5);

  const remainingLeave = leaveBalanceRow
    ? Math.max(
        0,
        Number(leaveBalanceRow.quotaDays) - Number(leaveBalanceRow.usedDays),
      )
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
            Halo, {actor.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ringkasan akun kerja dan akses cepat operasional harian.
          </p>
        </div>
        <StatusBadge domain="employment" status="active" />
      </div>

      {/* Ringkasan Profil & Saldo Cuti */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Identitas Karyawan
            </p>
            <p className="font-mono text-lg font-semibold text-slate-900">
              {actor.nik}
            </p>
            <p className="text-sm text-slate-600">
              {ROLE_LABELS[actor.role]} ·{" "}
              {departmentRow
                ? `${departmentRow.name} (${departmentRow.code})`
                : "-"}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Atasan Langsung
            </p>
            <p className="text-base font-semibold text-slate-900">
              {managerRow ? managerRow.fullName : "Belum ditetapkan"}
            </p>
            <p className="font-mono text-xs text-slate-600">
              {managerRow ? managerRow.nik : "-"}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Sisa Cuti Tahunan ({currentYear})
            </p>
            <p className="font-mono text-2xl font-bold text-teal-800">
              {remainingLeave} hari
            </p>
            <p className="text-xs text-slate-600">
              {leaveBalanceRow
                ? `Terpakai ${Number(leaveBalanceRow.usedDays)} dari ${Number(leaveBalanceRow.quotaDays)} hari`
                : "Saldo cuti belum dikonfigurasi HR"}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Akses Cepat */}
      <Card>
        <CardHeader>
          <h2 className="font-heading text-lg font-semibold text-slate-900">
            Akses Cepat
          </h2>
        </CardHeader>
        <CardBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              href="/assets"
              className="flex min-h-14 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:border-teal-600 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <Package
                size={22}
                weight="regular"
                className="shrink-0 text-teal-700"
                aria-hidden="true"
              />
              <span>Pinjam Aset (Segera Fase 1C)</span>
            </Link>

            <Link
              href="/change-password"
              className="flex min-h-14 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:border-teal-600 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <Key
                size={22}
                weight="regular"
                className="shrink-0 text-teal-700"
                aria-hidden="true"
              />
              <span>Ganti Password</span>
            </Link>

            {actor.role === "hr_ga" || actor.role === "admin" ? (
              <Link
                href="/hr/employees"
                className="flex min-h-14 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:border-teal-600 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                <UsersThree
                  size={22}
                  weight="regular"
                  className="shrink-0 text-teal-700"
                  aria-hidden="true"
                />
                <span>Kelola Karyawan & CSV</span>
              </Link>
            ) : null}

            {actor.role === "admin" ? (
              <Link
                href="/admin/settings"
                className="flex min-h-14 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:border-teal-600 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                <GearSix
                  size={22}
                  weight="regular"
                  className="shrink-0 text-teal-700"
                  aria-hidden="true"
                />
                <span>Pengaturan Sistem</span>
              </Link>
            ) : null}
          </div>
        </CardBody>
      </Card>

      {/* Pengumuman Internal */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Megaphone
              size={20}
              weight="regular"
              className="text-orange-600"
              aria-hidden="true"
            />
            <h2 className="font-heading text-lg font-semibold text-slate-900">
              Pengumuman Internal
            </h2>
          </div>
        </CardHeader>
        <CardBody>
          {activeAnnouncements.length === 0 ? (
            <EmptyState
              title="Belum ada pengumuman aktif"
              description="Pengumuman dari HR/Admin untuk divisi Anda akan tampil di sini."
            />
          ) : (
            <ul className="space-y-3">
              {activeAnnouncements.map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-4"
                >
                  <h3 className="font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-1 text-sm text-slate-700">{item.content}</p>
                  <p className="mt-2 font-mono text-xs text-slate-500">
                    Berlaku: {formatDateWib(item.startDate)} –{" "}
                    {formatDateWib(item.endDate)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
