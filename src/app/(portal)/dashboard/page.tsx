import Link from "next/link";
import { and, eq } from "drizzle-orm";
import {
  ArrowRight,
  CheckCircle,
  CheckSquareOffset,
  FileCsv,
  House,
  Info,
  Megaphone,
  PushPin,
  ShieldCheck,
  WarningCircle,
  X,
} from "@phosphor-icons/react/ssr";
import { getDb } from "@/db";
import { departments, employees, leaveBalances } from "@/db/schema";
import { getDemoDashboardData, isDemoMode } from "@/shared/lib/demo";
import { formatDateWib, ROLE_LABELS } from "@/shared/lib/format";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import {
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  QuickActionGrid,
  StatusBadge,
} from "@/shared/ui";
import {
  ANNOUNCEMENT_CATEGORY_BADGE_CLASSES,
  ANNOUNCEMENT_CATEGORY_LABELS,
} from "@/features/announcements/helpers";
import { getDashboardAnnouncementHighlights } from "@/features/announcements/queries";
import type { AnnouncementItem } from "@/features/announcements/types";
import { DashboardAnalyticsSection } from "@/features/analytics/components/dashboard-analytics-section";
import { getDashboardAnalytics } from "@/features/analytics/queries";
import type { DashboardAnalyticsBundle } from "@/features/analytics/types";
import { getPendingApprovalCount } from "@/features/approvals/queries";
import {
  buildQuickActionItems,
  getDisabledModuleDefinition,
} from "@/features/feature-flags/helpers";
import { getEnabledModules } from "@/features/feature-flags/queries";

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
  const [resolvedParams, enabledModules] = await Promise.all([
    searchParams ? searchParams : Promise.resolve({} as Record<string, string | string[] | undefined>),
    getEnabledModules(),
  ]);

  const rawYear =
    typeof resolvedParams.year === "string" ? resolvedParams.year : undefined;
  const rawMonth =
    typeof resolvedParams.month === "string" ? resolvedParams.month : undefined;
  const rawModuleDisabled =
    typeof resolvedParams.module_disabled === "string"
      ? resolvedParams.module_disabled
      : undefined;
  const disabledModuleNotice = getDisabledModuleDefinition(rawModuleDisabled);

  const canViewAnalytics =
    enabledModules.analytics &&
    (actor.role === "hr_ga" ||
      actor.role === "admin" ||
      actor.role === "lead");
  const activeTab: DashboardViewTab = canViewAnalytics
    ? parseDashboardTab(resolvedParams.tab)
    : "personal";

  const showAnnouncementsPanel = enabledModules.announcements;
  const shouldLoadApprovalsCount =
    enabledModules.approvals && actor.role !== "employee";

  const currentYear = new Date().getUTCFullYear();

  let departmentRow: { name: string; code: string } | null = null;
  let managerRow: { fullName: string; nik: string } | null = null;
  let leaveBalanceRow: { quotaDays: string; usedDays: string } | null = null;
  let highlightAnnouncements: AnnouncementItem[] = [];
  let unreadRequiredAnnouncementsCount = 0;
  let pendingApprovalCount = 0;
  let analyticsBundle: DashboardAnalyticsBundle | null = null;

  if (isDemoMode()) {
    const demoData = getDemoDashboardData(actor);
    departmentRow = demoData.departmentRow;
    managerRow = demoData.managerRow;
    leaveBalanceRow = demoData.leaveBalanceRow;

    const [highlights, fetchedAnalytics, fetchedPendingApprovals] =
      await Promise.all([
        showAnnouncementsPanel
          ? getDashboardAnnouncementHighlights(actor, 2)
          : Promise.resolve({ items: [], unreadRequiredCount: 0 }),
        canViewAnalytics
          ? getDashboardAnalytics(actor, { year: rawYear, month: rawMonth })
          : Promise.resolve(null),
        shouldLoadApprovalsCount
          ? getPendingApprovalCount(actor)
          : Promise.resolve(0),
      ]);
    highlightAnnouncements = highlights.items;
    unreadRequiredAnnouncementsCount = highlights.unreadRequiredCount;
    analyticsBundle = fetchedAnalytics;
    pendingApprovalCount = fetchedPendingApprovals;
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

    const [highlights, fetchedAnalytics, fetchedPendingApprovals] =
      await Promise.all([
        showAnnouncementsPanel
          ? getDashboardAnnouncementHighlights(actor, 2)
          : Promise.resolve({ items: [], unreadRequiredCount: 0 }),
        canViewAnalytics
          ? getDashboardAnalytics(actor, { year: rawYear, month: rawMonth })
          : Promise.resolve(null),
        shouldLoadApprovalsCount
          ? getPendingApprovalCount(actor)
          : Promise.resolve(0),
      ]);

    highlightAnnouncements = highlights.items;
    unreadRequiredAnnouncementsCount = highlights.unreadRequiredCount;
    analyticsBundle = fetchedAnalytics;
    pendingApprovalCount = fetchedPendingApprovals;
  }

  const remainingLeave = leaveBalanceRow
    ? Math.max(
        0,
        Number(leaveBalanceRow.quotaDays) - Number(leaveBalanceRow.usedDays),
      )
    : 0;

  const quickActionItems = buildQuickActionItems({
    role: actor.role,
    enabledModules,
    pendingApprovalCount,
    unreadAnnouncementCount: unreadRequiredAnnouncementsCount,
  });

  const showPersonalSection =
    !canViewAnalytics || activeTab === "all" || activeTab === "personal";
  const showAnalyticsSection =
    canViewAnalytics &&
    analyticsBundle !== null &&
    (activeTab === "all" || activeTab === "analytics");

  return (
    <div className="space-y-5">
      {/* Banner Info Ramah saat redirect ?module_disabled=... */}
      {disabledModuleNotice ? (
        <div
          role="status"
          className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-l-[3px] border-amber-400 border-l-amber-700 bg-amber-50 px-4 py-3.5 text-sm text-amber-950"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <Info
              size={20}
              weight="fill"
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-amber-800"
            />
            <div className="min-w-0">
              <p className="font-semibold">
                Modul {disabledModuleNotice.label} sedang dinonaktifkan sementara
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
                Halaman tersebut saat ini dinonaktifkan oleh Owner Sistem. Anda
                dialihkan kembali ke Beranda dan tetap dapat menggunakan modul
                aktif lainnya.
              </p>
            </div>
          </div>

          <Link
            href="/dashboard"
            aria-label="Tutup pemberitahuan modul nonaktif"
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md border border-amber-400 bg-white px-2.5 py-1 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <X size={14} weight="regular" aria-hidden="true" />
            <span>Tutup</span>
          </Link>
        </div>
      ) : null}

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
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-slate-600">
            <span className="font-mono font-semibold tabular-nums text-slate-900">
              {actor.nik}
            </span>
            <span aria-hidden="true">·</span>
            <span>{ROLE_LABELS[actor.role]}</span>
            {actor.isSystemOwner ? (
              <span className="inline-flex items-center gap-1 rounded-sm border border-teal-700 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-900">
                <ShieldCheck size={13} weight="fill" aria-hidden="true" />
                <span>Owner Sistem</span>
              </span>
            ) : null}
          </p>
        </div>
        <StatusBadge domain="employment" status="active" />
      </header>

      {/* Quick-Action Icon Grid (RBAC + enabledModules) */}
      <QuickActionGrid items={quickActionItems} />

      {/* Tab switcher Dashboard (tampil khusus hr_ga, admin, dan lead saat analytics aktif) */}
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

      {/* Section Analitik & Ekspor (tampil untuk hr_ga, admin, dan lead saat analytics aktif) */}
      {showAnalyticsSection && analyticsBundle ? (
        <DashboardAnalyticsSection analytics={analyticsBundle} />
      ) : null}

      {/* Grid asimetris: ringkasan pribadi + pengumuman (bila modul announcements aktif) */}
      {showPersonalSection ? (
        <div
          className={
            showAnnouncementsPanel
              ? "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
              : "grid grid-cols-1 gap-5"
          }
        >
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

          {showAnnouncementsPanel ? (
            /* Pengumuman Penting / Belum Dibaca (maks 2 item teratas) */
            <Card className="self-start">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Megaphone
                      size={18}
                      weight="regular"
                      className="text-teal-700"
                      aria-hidden="true"
                    />
                    <h2 className="label-micro text-slate-700">
                      Pengumuman Penting & SOP
                    </h2>
                  </div>
                  {unreadRequiredAnnouncementsCount > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-sm border border-amber-500 bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-950">
                      <WarningCircle
                        size={12}
                        weight="fill"
                        aria-hidden="true"
                      />
                      <span>
                        {unreadRequiredAnnouncementsCount} belum dibaca
                      </span>
                    </span>
                  ) : null}
                </div>
              </CardHeader>
              <CardBody className="space-y-3">
                {highlightAnnouncements.length === 0 ? (
                  <EmptyState
                    title="Belum ada pengumuman aktif"
                    description="Pengumuman, memo, dan SOP perusahaan akan tampil di sini."
                  />
                ) : (
                  <ul className="space-y-3">
                    {highlightAnnouncements.map((item) => (
                      <li
                        key={item.id}
                        className={[
                          "rounded-md border border-l-[3px] border-slate-200 bg-slate-50 p-3.5",
                          item.requiresAcknowledgment && !item.hasAcknowledged
                            ? "border-l-amber-600"
                            : "border-l-teal-700",
                        ].join(" ")}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-semibold ${ANNOUNCEMENT_CATEGORY_BADGE_CLASSES[item.category]}`}
                          >
                            {ANNOUNCEMENT_CATEGORY_LABELS[item.category]}
                          </span>
                          {item.isPinned ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800">
                              <PushPin
                                size={12}
                                weight="fill"
                                aria-hidden="true"
                              />
                              <span>Pinned</span>
                            </span>
                          ) : null}
                          {item.requiresAcknowledgment ? (
                            item.hasAcknowledged ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                                <CheckCircle
                                  size={12}
                                  weight="fill"
                                  aria-hidden="true"
                                />
                                <span>Sudah Dibaca</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900">
                                <WarningCircle
                                  size={12}
                                  weight="fill"
                                  aria-hidden="true"
                                />
                                <span>Wajib Baca</span>
                              </span>
                            )
                          ) : null}
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">
                          {item.title}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-700">
                          {item.content}
                        </p>
                        <p className="mt-2 font-mono text-[11px] tabular-nums text-slate-500">
                          Terbit {formatDateWib(item.publishedAt)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                <Link
                  href="/announcements"
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                >
                  <span>Buka Pusat Pengumuman & SOP</span>
                  <ArrowRight size={16} weight="regular" aria-hidden="true" />
                </Link>
              </CardBody>
            </Card>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
