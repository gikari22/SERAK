import Link from "next/link";
import { and, desc, eq, gte, isNull, lte, or } from "drizzle-orm";
import {
  CalendarBlank,
  CheckSquareOffset,
  FileCsv,
  GearSix,
  House,
  Key,
  Megaphone,
  Package,
  Ticket,
  UsersThree,
} from "@phosphor-icons/react/ssr";
import { getDb } from "@/db";
import {
  announcements,
  departments,
  employees,
  leaveBalances,
} from "@/db/schema";
import { getDemoDashboardData, isDemoMode } from "@/shared/lib/demo";
import { formatDateWib, ROLE_LABELS } from "@/shared/lib/format";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  StatusBadge,
} from "@/shared/ui";
import { DashboardAnalyticsSection } from "@/features/analytics/components/dashboard-analytics-section";
import { getDashboardAnalytics } from "@/features/analytics/queries";
import type { DashboardAnalyticsBundle } from "@/features/analytics/types";

export const dynamic = "force-dynamic";

type DashboardViewTab = "all" | "analytics" | "personal";

function parseDashboardTab(raw: unknown): DashboardViewTab {
  if (raw === "analytics" || raw === "personal" || raw === "all") {
    return raw;
  }
  return "all";
}

function buildDashboardTabHref(
  tab: DashboardViewTab,
  year?: string,
  month?: string,
): string {
  const params = new URLSearchParams();
  if (tab !== "all") {
    params.set("tab", tab);
  }
  if (year) {
    params.set("year", year);
  }
  if (month) {
    params.set("month", month);
  }
  const qs = params.toString();
  return qs ? `/dashboard?${qs}` : "/dashboard";
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireActiveEmployee();
  const resolvedParams = searchParams ? await searchParams : {};
  const rawYear =
    typeof resolvedParams.year === "string" ? resolvedParams.year : undefined;
  const rawMonth =
    typeof resolvedParams.month === "string" ? resolvedParams.month : undefined;

  const canViewAnalytics =
    actor.role === "hr_ga" ||
    actor.role === "admin" ||
    actor.role === "lead";
  const activeTab: DashboardViewTab = canViewAnalytics
    ? parseDashboardTab(resolvedParams.tab)
    : "personal";

  const currentYear = new Date().getUTCFullYear();
  const todayIso = new Date().toISOString().slice(0, 10);

  let departmentRow: { name: string; code: string } | null = null;
  let managerRow: { fullName: string; nik: string } | null = null;
  let leaveBalanceRow: { quotaDays: string; usedDays: string } | null = null;
  let activeAnnouncements: Array<{
    id: string;
    title: string;
    content: string;
    startDate: string;
    endDate: string;
  }> = [];
  let analyticsBundle: DashboardAnalyticsBundle | null = null;

  if (isDemoMode()) {
    const demoData = getDemoDashboardData(actor);
    departmentRow = demoData.departmentRow;
    managerRow = demoData.managerRow;
    leaveBalanceRow = demoData.leaveBalanceRow;
    activeAnnouncements = demoData.activeAnnouncements;

    if (canViewAnalytics) {
      analyticsBundle = await getDashboardAnalytics(actor, {
        year: rawYear,
        month: rawMonth,
      });
    }
  } else {
    const db = getDb();

    const [dept] = await db
      .select({ name: departments.name, code: departments.code })
      .from(departments)
      .where(eq(departments.id, actor.departmentId))
      .limit(1);
    departmentRow = dept ?? null;

    managerRow = actor.managerId
      ? (
          await db
            .select({ fullName: employees.fullName, nik: employees.nik })
            .from(employees)
            .where(eq(employees.id, actor.managerId))
            .limit(1)
        )[0] ?? null
      : null;

    const [balance] = await db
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
    leaveBalanceRow = balance ?? null;

    const [fetchedAnnouncements, fetchedAnalytics] = await Promise.all([
      db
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
        .limit(5),
      canViewAnalytics
        ? getDashboardAnalytics(actor, { year: rawYear, month: rawMonth })
        : Promise.resolve(null),
    ]);

    activeAnnouncements = fetchedAnnouncements;
    analyticsBundle = fetchedAnalytics;
  }

  const remainingLeave = leaveBalanceRow
    ? Math.max(
        0,
        Number(leaveBalanceRow.quotaDays) - Number(leaveBalanceRow.usedDays),
      )
    : 0;

  const actionClass =
    "flex min-h-12 flex-1 items-center gap-2.5 px-4 text-sm font-semibold text-slate-900 transition-colors hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700 sm:min-w-48";
  const iconClass = "shrink-0 text-teal-700";

  const showPersonalSection =
    !canViewAnalytics || activeTab === "all" || activeTab === "personal";
  const showAnalyticsSection =
    canViewAnalytics &&
    analyticsBundle !== null &&
    (activeTab === "all" || activeTab === "analytics");

  return (
    <div className="space-y-5">
      {/* Header: identitas operasional */}
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <p className="label-micro text-slate-600">
            {departmentRow
              ? `${departmentRow.name} · ${departmentRow.code}`
              : "Departemen belum ditetapkan"}
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-slate-900">
            Halo, {actor.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            <span className="font-mono font-semibold tabular-nums text-slate-900">
              {actor.nik}
            </span>
            <span aria-hidden="true"> · </span>
            {ROLE_LABELS[actor.role]}
          </p>
        </div>
        <StatusBadge domain="employment" status="active" />
      </header>

      {/* Action bar */}
      <nav
        aria-label="Aksi cepat"
        className="flex flex-col divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white sm:flex-row sm:flex-wrap sm:divide-x sm:divide-y-0"
      >
        <Link href="/assets" className={actionClass}>
          <Package
            size={20}
            weight="regular"
            className={iconClass}
            aria-hidden="true"
          />
          <span>Aset & Pinjaman</span>
        </Link>
        <Link href="/requests" className={actionClass}>
          <CalendarBlank
            size={20}
            weight="regular"
            className={iconClass}
            aria-hidden="true"
          />
          <span>Pengajuan HR</span>
        </Link>
        <Link href="/tickets" className={actionClass}>
          <Ticket
            size={20}
            weight="regular"
            className={iconClass}
            aria-hidden="true"
          />
          <span>Tiket Divisi</span>
        </Link>
        <Link href="/change-password" className={actionClass}>
          <Key
            size={20}
            weight="regular"
            className={iconClass}
            aria-hidden="true"
          />
          <span>Ganti Password</span>
        </Link>
        {actor.role === "hr_ga" || actor.role === "admin" ? (
          <Link href="/hr/employees" className={actionClass}>
            <UsersThree
              size={20}
              weight="regular"
              className={iconClass}
              aria-hidden="true"
            />
            <span>Kelola Karyawan & CSV</span>
          </Link>
        ) : null}
        {actor.role === "admin" ? (
          <Link href="/admin/settings" className={actionClass}>
            <GearSix
              size={20}
              weight="regular"
              className={iconClass}
              aria-hidden="true"
            />
            <span>Pengaturan Sistem</span>
          </Link>
        ) : null}
      </nav>

      {/* Tab switcher Dashboard (tampil khusus hr_ga, admin, dan lead) */}
      {canViewAnalytics ? (
        <nav
          aria-label="Mode tampilan dashboard"
          className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
        >
          {(
            [
              {
                id: "all" as const,
                label: "Semua Panel",
                icon: CheckSquareOffset,
              },
              {
                id: "analytics" as const,
                label: "Analitik & Ekspor",
                icon: FileCsv,
              },
              {
                id: "personal" as const,
                label: "Ringkasan Pribadi",
                icon: House,
              },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <Link
                key={tab.id}
                href={buildDashboardTabHref(tab.id, rawYear, rawMonth)}
                scroll={false}
                aria-current={isActive ? "page" : undefined}
                className={[
                  "inline-flex min-h-11 items-center gap-2 rounded-md border px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700",
                  isActive
                    ? "border-teal-700 bg-teal-700 text-white"
                    : "border-slate-300 bg-white text-slate-800 hover:bg-teal-50",
                ].join(" ")}
              >
                <Icon
                  size={18}
                  weight={isActive ? "fill" : "regular"}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}

      {/* Section Analitik & Ekspor (tampil untuk hr_ga, admin, dan lead) */}
      {showAnalyticsSection && analyticsBundle ? (
        <DashboardAnalyticsSection analytics={analyticsBundle} />
      ) : null}

      {/* Grid asimetris: ringkasan pribadi (lebar) + pengumuman (sempit) */}
      {showPersonalSection ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            <Card className="border-l-[3px] border-l-teal-700">
              <CardBody>
                <p className="label-micro text-slate-600">
                  Sisa Cuti Tahunan ({currentYear})
                </p>
                <p className="mt-2 font-mono text-4xl font-bold tabular-nums text-teal-700">
                  {remainingLeave}
                  <span className="ml-2 text-base font-semibold text-slate-600">
                    hari
                  </span>
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {leaveBalanceRow
                    ? `Terpakai ${Number(leaveBalanceRow.usedDays)} dari ${Number(leaveBalanceRow.quotaDays)} hari`
                    : "Saldo cuti belum dikonfigurasi HR"}
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <h2 className="label-micro text-slate-700">Profil Kerja</h2>
              </CardHeader>
              <CardBody>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                  <div>
                    <dt className="label-micro text-slate-600">NIK</dt>
                    <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                      {actor.nik}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-micro text-slate-600">
                      Departemen / Role
                    </dt>
                    <dd className="mt-1 text-base font-semibold text-slate-900">
                      {departmentRow
                        ? `${departmentRow.name} (${departmentRow.code})`
                        : "-"}{" "}
                      · {ROLE_LABELS[actor.role]}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-micro text-slate-600">
                      Atasan Langsung
                    </dt>
                    <dd className="mt-1 text-base font-semibold text-slate-900">
                      {managerRow ? managerRow.fullName : "Belum ditetapkan"}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-micro text-slate-600">NIK Atasan</dt>
                    <dd className="mt-1 font-mono text-base tabular-nums text-slate-900">
                      {managerRow ? managerRow.nik : "-"}
                    </dd>
                  </div>
                </dl>
              </CardBody>
            </Card>
          </div>

          {/* Pengumuman Internal */}
          <Card className="self-start">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Megaphone
                  size={18}
                  weight="regular"
                  className="text-orange-600"
                  aria-hidden="true"
                />
                <h2 className="label-micro text-slate-700">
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
                      className="rounded-md border border-l-[3px] border-slate-200 border-l-orange-600 bg-slate-50 p-3.5"
                    >
                      <h3 className="font-semibold text-slate-900">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-sm text-slate-700">
                        {item.content}
                      </p>
                      <p className="mt-2 font-mono text-xs tabular-nums text-slate-600">
                        {formatDateWib(item.startDate)} –{" "}
                        {formatDateWib(item.endDate)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
