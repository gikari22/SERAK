import type { UserRole } from "@/shared/constants/roles";

export const CORE_MODULE_KEYS = [
  "dashboard",
  "notifications",
  "employees",
  "settings",
] as const;

export type CoreModuleKey = (typeof CORE_MODULE_KEYS)[number];

export const TOGGLEABLE_MODULE_KEYS = [
  "hr_requests",
  "approvals",
  "assets",
  "tickets",
  "announcements",
  "analytics",
  "chatter",
] as const;

export type ToggleableModuleKey = (typeof TOGGLEABLE_MODULE_KEYS)[number];
export type AppModuleKey = ToggleableModuleKey | CoreModuleKey;
export type EnabledModulesMap = Record<ToggleableModuleKey, boolean>;

export interface ToggleableModuleDefinition {
  key: ToggleableModuleKey;
  label: string;
  shortLabel: string;
  description: string;
  affectedRoutes: readonly string[];
}

export interface CoreModuleDefinition {
  key: CoreModuleKey;
  label: string;
  description: string;
}

export const TOGGLEABLE_MODULES: readonly ToggleableModuleDefinition[] = [
  {
    key: "hr_requests",
    label: "Pengajuan HR & Lembur",
    shortLabel: "Pengajuan HR",
    description:
      "Pengajuan cuti tahunan, izin operasional, SPL lembur, koreksi absen, serta kalender cuti tim.",
    affectedRoutes: ["/requests"],
  },
  {
    key: "approvals",
    label: "Persetujuan & Delegasi",
    shortLabel: "Persetujuan",
    description:
      "Inbox persetujuan berjenjang Atasan → HR, delegasi approver OOO, dan eskalasi SLA.",
    affectedRoutes: ["/approvals"],
  },
  {
    key: "assets",
    label: "Aset, Inventaris & Lisensi SaaS",
    shortLabel: "Aset & SaaS",
    description:
      "Katalog peminjaman aset kantor/gudang, inventaris PIC permanen, dan manajemen seat SaaS.",
    affectedRoutes: ["/assets"],
  },
  {
    key: "tickets",
    label: "Tiket Lintas Divisi",
    shortLabel: "Tiket Divisi",
    description:
      "Pelaporan kendala operasional antar departemen, pemantauan target SLA, dan komentar tindak lanjut.",
    affectedRoutes: ["/tickets"],
  },
  {
    key: "announcements",
    label: "Pengumuman, Memo & SOP",
    shortLabel: "Pengumuman & SOP",
    description:
      "Distribusi pengumuman resmi, memo departemen, dokumen SOP, dan pencatatan bukti baca karyawan.",
    affectedRoutes: ["/announcements"],
  },
  {
    key: "analytics",
    label: "Grafik Analitik & Ekspor CSV",
    shortLabel: "Analitik & CSV",
    description:
      "Visualisasi 4 grafik operasional periode tutup buku di Beranda serta unduhan laporan CSV analitik.",
    affectedRoutes: ["/dashboard", "/api/analytics/export"],
  },
  {
    key: "chatter",
    label: "Record Chatter & Catatan Internal",
    shortLabel: "Record Chatter",
    description:
      "Timeline jejak audit terpadu dan diskusi catatan internal HR/GA pada panel detail transaksi.",
    affectedRoutes: [],
  },
];

export const CORE_MODULES: readonly CoreModuleDefinition[] = [
  {
    key: "dashboard",
    label: "Beranda & Profil Akun",
    description: "Halaman utama operasional, ringkasan cuti, dan keamanan sandi.",
  },
  {
    key: "notifications",
    label: "Pusat Notifikasi In-App",
    description: "Pemberitahuan real-time status pengajuan, tiket, dan SLA.",
  },
  {
    key: "employees",
    label: "Direktori Karyawan & CSV",
    description: "Manajemen master karyawan, offboarding, dan impor/ekspor CSV.",
  },
  {
    key: "settings",
    label: "Pengaturan & Kontrol Sistem",
    description: "Parameter kebijakan global dan panel kontrol modul Owner Sistem.",
  },
];

export const DEFAULT_ENABLED_MODULES: Readonly<EnabledModulesMap> =
  Object.freeze({
    hr_requests: true,
    approvals: true,
    assets: true,
    tickets: true,
    announcements: true,
    analytics: true,
    chatter: true,
  });

export const MODULE_DISABLED_ERROR_MESSAGE =
  "Modul ini sedang dinonaktifkan oleh Owner sistem.";

export function isToggleableModuleKey(
  value: unknown,
): value is ToggleableModuleKey {
  return (
    typeof value === "string" &&
    (TOGGLEABLE_MODULE_KEYS as readonly string[]).includes(value)
  );
}

export function isCoreModuleKey(value: unknown): value is CoreModuleKey {
  return (
    typeof value === "string" &&
    (CORE_MODULE_KEYS as readonly string[]).includes(value)
  );
}

/**
 * Menormalkan input konfigurasi modul dari JSONB / payload client.
 * - Semua modul yang tidak disebut eksplisit otomatis default `true`.
 * - Kunci asing atau upaya mematikan modul inti (`dashboard`, `notifications`,
 *   `employees`, `settings`) diabaikan sepenuhnya.
 */
export function normalizeEnabledModules(raw: unknown): EnabledModulesMap {
  const source =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  return {
    hr_requests:
      typeof source.hr_requests === "boolean"
        ? source.hr_requests
        : DEFAULT_ENABLED_MODULES.hr_requests,
    approvals:
      typeof source.approvals === "boolean"
        ? source.approvals
        : DEFAULT_ENABLED_MODULES.approvals,
    assets:
      typeof source.assets === "boolean"
        ? source.assets
        : DEFAULT_ENABLED_MODULES.assets,
    tickets:
      typeof source.tickets === "boolean"
        ? source.tickets
        : DEFAULT_ENABLED_MODULES.tickets,
    announcements:
      typeof source.announcements === "boolean"
        ? source.announcements
        : DEFAULT_ENABLED_MODULES.announcements,
    analytics:
      typeof source.analytics === "boolean"
        ? source.analytics
        : DEFAULT_ENABLED_MODULES.analytics,
    chatter:
      typeof source.chatter === "boolean"
        ? source.chatter
        : DEFAULT_ENABLED_MODULES.chatter,
  };
}

/**
 * Mengecek apakah suatu modul aktif.
 * Modul inti (`dashboard`, `notifications`, `employees`, `settings`) kebal
 * dinonaktifkan dan selalu mengembalikan `true`.
 */
export function isModuleEnabled(
  enabledModules: unknown,
  moduleKey: AppModuleKey | string,
): boolean {
  if (isCoreModuleKey(moduleKey)) {
    return true;
  }
  if (isToggleableModuleKey(moduleKey)) {
    const normalized = normalizeEnabledModules(enabledModules);
    return normalized[moduleKey];
  }
  return false;
}

export function getDisabledModuleDefinition(
  rawModuleKey: unknown,
): ToggleableModuleDefinition | null {
  if (!isToggleableModuleKey(rawModuleKey)) {
    return null;
  }
  return TOGGLEABLE_MODULES.find((item) => item.key === rawModuleKey) ?? null;
}

export function computeEnabledModulesDiff(
  before: EnabledModulesMap,
  after: EnabledModulesMap,
): Record<ToggleableModuleKey, { from: boolean; to: boolean }> | Record<string, { from: boolean; to: boolean }> {
  const diff: Record<string, { from: boolean; to: boolean }> = {};
  for (const key of TOGGLEABLE_MODULE_KEYS) {
    if (before[key] !== after[key]) {
      diff[key] = { from: before[key], to: after[key] };
    }
  }
  return diff;
}

export function isStrictSystemOwner(
  actor: { role: UserRole; isSystemOwner?: boolean } | null | undefined,
): boolean {
  return Boolean(actor && actor.role === "admin" && actor.isSystemOwner === true);
}

// ============================================================================
// NAVIGATION & QUICK-ACTION FILTERING (CLIENT-SAFE, RBAC + FEATURE FLAGS)
// ============================================================================

export type PortalNavIconKey =
  | "home"
  | "announcements"
  | "assets"
  | "requests"
  | "approvals"
  | "tickets"
  | "employees"
  | "settings"
  | "password";

export interface PortalNavItem {
  id: string;
  href: string;
  label: string;
  mobileLabel: string;
  description: string;
  icon: PortalNavIconKey;
  group: "operasional" | "hr_admin";
  roles: readonly UserRole[];
  moduleKey: AppModuleKey;
}

export const PORTAL_NAV_ITEMS: readonly PortalNavItem[] = [
  {
    id: "dashboard",
    href: "/dashboard",
    label: "Beranda",
    mobileLabel: "Beranda",
    description: "Ringkasan operasional & akses cepat",
    icon: "home",
    group: "operasional",
    roles: ["employee", "lead", "hr_ga", "admin"],
    moduleKey: "dashboard",
  },
  {
    id: "announcements",
    href: "/announcements",
    label: "Pengumuman & SOP",
    mobileLabel: "Info & SOP",
    description: "Papan pengumuman, memo, & dokumen SOP",
    icon: "announcements",
    group: "operasional",
    roles: ["employee", "lead", "hr_ga", "admin"],
    moduleKey: "announcements",
  },
  {
    id: "requests",
    href: "/requests",
    label: "Pengajuan HR",
    mobileLabel: "Ajukan",
    description: "Cuti tahunan, izin, SPL lembur, & absen",
    icon: "requests",
    group: "operasional",
    roles: ["employee", "lead", "hr_ga", "admin"],
    moduleKey: "hr_requests",
  },
  {
    id: "approvals",
    href: "/approvals",
    label: "Inbox Approval",
    mobileLabel: "Approval",
    description: "Persetujuan tim & delegasi OOO",
    icon: "approvals",
    group: "operasional",
    roles: ["lead", "hr_ga", "admin"],
    moduleKey: "approvals",
  },
  {
    id: "tickets",
    href: "/tickets",
    label: "Tiket Divisi",
    mobileLabel: "Tiket",
    description: "Bantuan & koordinasi lintas departemen",
    icon: "tickets",
    group: "operasional",
    roles: ["employee", "lead", "hr_ga", "admin"],
    moduleKey: "tickets",
  },
  {
    id: "assets",
    href: "/assets",
    label: "Aset & Pinjaman",
    mobileLabel: "Aset",
    description: "Peminjaman aset, inventaris, & lisensi SaaS",
    icon: "assets",
    group: "operasional",
    roles: ["employee", "lead", "hr_ga", "admin"],
    moduleKey: "assets",
  },
  {
    id: "employees",
    href: "/hr/employees",
    label: "Karyawan & CSV",
    mobileLabel: "Karyawan",
    description: "Direktori karyawan, offboarding, & CSV",
    icon: "employees",
    group: "hr_admin",
    roles: ["hr_ga", "admin"],
    moduleKey: "employees",
  },
  {
    id: "settings",
    href: "/admin/settings",
    label: "Pengaturan",
    mobileLabel: "Setelan",
    description: "Kebijakan sistem, SLA, & kontrol modul",
    icon: "settings",
    group: "hr_admin",
    roles: ["admin"],
    moduleKey: "settings",
  },
];

const MOBILE_PRIMARY_PRIORITY_BY_ROLE: Record<UserRole, readonly string[]> = {
  employee: [
    "/dashboard",
    "/requests",
    "/assets",
    "/tickets",
    "/announcements",
  ],
  lead: [
    "/dashboard",
    "/approvals",
    "/assets",
    "/tickets",
    "/requests",
    "/announcements",
  ],
  hr_ga: [
    "/dashboard",
    "/approvals",
    "/assets",
    "/tickets",
    "/requests",
    "/hr/employees",
    "/announcements",
  ],
  admin: [
    "/dashboard",
    "/approvals",
    "/assets",
    "/tickets",
    "/requests",
    "/hr/employees",
    "/admin/settings",
    "/announcements",
  ],
};

export function filterPortalNavItems(
  role: UserRole,
  enabledModules?: unknown,
): PortalNavItem[] {
  return PORTAL_NAV_ITEMS.filter(
    (item) =>
      item.roles.includes(role) &&
      isModuleEnabled(enabledModules, item.moduleKey),
  );
}

export interface ResolvedMobileBottomNav {
  /** Maksimal 4 item utama pada Bottom Navigation Bar (slot ke-5 untuk tombol "Lainnya") */
  primaryItems: PortalNavItem[];
  /** Seluruh item navigasi yang diizinkan RBAC + Feature Flags untuk ditampilkan di Drawer "Lainnya" */
  allAllowedItems: PortalNavItem[];
  /** Item yang tidak tampil di primary bar (hanya ada di Drawer "Lainnya") */
  overflowItems: PortalNavItem[];
}

export function resolveMobileBottomNav(
  role: UserRole,
  enabledModules?: unknown,
  maxPrimaryItems: number = 4,
): ResolvedMobileBottomNav {
  const allAllowedItems = filterPortalNavItems(role, enabledModules);
  const allowedByHref = new Map(allAllowedItems.map((item) => [item.href, item]));
  const priorityHrefs = MOBILE_PRIMARY_PRIORITY_BY_ROLE[role];

  const primaryItems: PortalNavItem[] = [];
  for (const href of priorityHrefs) {
    if (primaryItems.length >= maxPrimaryItems) {
      break;
    }
    const found = allowedByHref.get(href);
    if (found) {
      primaryItems.push(found);
    }
  }

  for (const item of allAllowedItems) {
    if (primaryItems.length >= maxPrimaryItems) {
      break;
    }
    if (!primaryItems.some((p) => p.href === item.href)) {
      primaryItems.push(item);
    }
  }

  const primaryHrefSet = new Set(primaryItems.map((item) => item.href));
  const overflowItems = allAllowedItems.filter(
    (item) => !primaryHrefSet.has(item.href),
  );

  return {
    primaryItems,
    allAllowedItems,
    overflowItems,
  };
}

export interface QuickActionItem {
  id: string;
  href: string;
  label: string;
  subtitle: string;
  icon: PortalNavIconKey;
  moduleKey: AppModuleKey;
  badgeCount?: number;
  badgeAriaLabel?: string;
}

interface QuickActionDefinition {
  id: string;
  href: string;
  label: string;
  subtitle: string;
  icon: PortalNavIconKey;
  moduleKey: AppModuleKey;
  roles: readonly UserRole[];
}

const QUICK_ACTION_DEFINITIONS: readonly QuickActionDefinition[] = [
  {
    id: "hr_requests",
    href: "/requests",
    label: "Ajukan Cuti/Lembur",
    subtitle: "Cuti, izin & SPL",
    icon: "requests",
    moduleKey: "hr_requests",
    roles: ["employee", "lead", "hr_ga", "admin"],
  },
  {
    id: "approvals",
    href: "/approvals",
    label: "Persetujuan",
    subtitle: "Inbox & delegasi",
    icon: "approvals",
    moduleKey: "approvals",
    roles: ["lead", "hr_ga", "admin"],
  },
  {
    id: "assets",
    href: "/assets",
    label: "Aset & Pinjam",
    subtitle: "Inventaris & SaaS",
    icon: "assets",
    moduleKey: "assets",
    roles: ["employee", "lead", "hr_ga", "admin"],
  },
  {
    id: "tickets",
    href: "/tickets",
    label: "Buat Tiket",
    subtitle: "Lintas divisi",
    icon: "tickets",
    moduleKey: "tickets",
    roles: ["employee", "lead", "hr_ga", "admin"],
  },
  {
    id: "announcements",
    href: "/announcements",
    label: "Pengumuman & SOP",
    subtitle: "Memo & wajib baca",
    icon: "announcements",
    moduleKey: "announcements",
    roles: ["employee", "lead", "hr_ga", "admin"],
  },
  {
    id: "employees",
    href: "/hr/employees",
    label: "Karyawan HR",
    subtitle: "Direktori & CSV",
    icon: "employees",
    moduleKey: "employees",
    roles: ["hr_ga", "admin"],
  },
  {
    id: "settings",
    href: "/admin/settings",
    label: "Pengaturan",
    subtitle: "Kebijakan & modul",
    icon: "settings",
    moduleKey: "settings",
    roles: ["admin"],
  },
  {
    id: "password",
    href: "/change-password",
    label: "Ganti Password",
    subtitle: "Keamanan akun",
    icon: "password",
    moduleKey: "dashboard",
    roles: ["employee", "lead", "hr_ga", "admin"],
  },
];

export interface BuildQuickActionOptions {
  role: UserRole;
  enabledModules?: unknown;
  pendingApprovalCount?: number;
  unreadAnnouncementCount?: number;
}

export function buildQuickActionItems({
  role,
  enabledModules,
  pendingApprovalCount = 0,
  unreadAnnouncementCount = 0,
}: BuildQuickActionOptions): QuickActionItem[] {
  return QUICK_ACTION_DEFINITIONS.filter(
    (def) =>
      def.roles.includes(role) &&
      isModuleEnabled(enabledModules, def.moduleKey),
  ).map((def) => {
    if (def.id === "approvals" && pendingApprovalCount > 0) {
      return {
        id: def.id,
        href: def.href,
        label: def.label,
        subtitle: def.subtitle,
        icon: def.icon,
        moduleKey: def.moduleKey,
        badgeCount: pendingApprovalCount,
        badgeAriaLabel: `${pendingApprovalCount} pengajuan menunggu persetujuan`,
      };
    }
    if (def.id === "announcements" && unreadAnnouncementCount > 0) {
      return {
        id: def.id,
        href: def.href,
        label: def.label,
        subtitle: def.subtitle,
        icon: def.icon,
        moduleKey: def.moduleKey,
        badgeCount: unreadAnnouncementCount,
        badgeAriaLabel: `${unreadAnnouncementCount} pengumuman wajib baca belum dikonfirmasi`,
      };
    }
    return {
      id: def.id,
      href: def.href,
      label: def.label,
      subtitle: def.subtitle,
      icon: def.icon,
      moduleKey: def.moduleKey,
    };
  });
}
