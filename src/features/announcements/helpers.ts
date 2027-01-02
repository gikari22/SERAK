import type { UserRole } from "@/shared/constants/roles";
import type {
  AnnouncementCategory,
  AnnouncementItem,
} from "@/features/announcements/types";

export const ANNOUNCEMENT_CATEGORIES: readonly AnnouncementCategory[] = [
  "pengumuman",
  "memo",
  "sop",
];

export const ANNOUNCEMENT_CATEGORY_LABELS: Record<
  AnnouncementCategory,
  string
> = {
  pengumuman: "Pengumuman",
  memo: "Memo Internal",
  sop: "SOP & Panduan",
};

export const ANNOUNCEMENT_CATEGORY_BADGE_CLASSES: Record<
  AnnouncementCategory,
  string
> = {
  pengumuman: "border-teal-300 bg-teal-50 text-teal-900",
  memo: "border-amber-400 bg-amber-50 text-amber-900",
  sop: "border-sky-300 bg-sky-50 text-sky-900",
};

export function canManageAnnouncements(role: UserRole): boolean {
  return role === "admin" || role === "hr_ga";
}

/**
 * Validasi protokol URL dokumen eksternal secara ketat (hanya http:// atau https://).
 * Menolak javascript:, data:, vbscript:, file:, dan skema berbahaya lainnya.
 */
export function isValidExternalDocumentUrl(
  rawUrl: string | null | undefined,
): boolean {
  if (rawUrl === null || rawUrl === undefined) {
    return true;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function normalizeDocumentUrl(
  rawUrl: string | null | undefined,
): string | null {
  if (rawUrl === null || rawUrl === undefined) {
    return null;
  }
  const trimmed = rawUrl.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function isAnnouncementExpired(
  expiresAt: string | Date | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!expiresAt) {
    return false;
  }
  const expiryDate =
    expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(expiryDate.getTime())) {
    return false;
  }
  return expiryDate.getTime() <= now.getTime();
}

export interface AnnouncementVisibilityTarget {
  isActive: boolean;
  targetDepartmentId: string | null;
  expiresAt: string | Date | null;
}

export interface AnnouncementViewer {
  role: UserRole;
  departmentId: string;
}

/**
 * Anti-IDOR visibility check untuk pengumuman, memo, dan SOP.
 * - admin & hr_ga dapat melihat semua item (termasuk arsip/divisi lain) untuk manajemen.
 * - lead & employee hanya dapat melihat item aktif, belum kedaluwarsa,
 *   yang menargetkan seluruh perusahaan (null) atau divisinya sendiri.
 */
export function canEmployeeViewAnnouncement(
  announcement: AnnouncementVisibilityTarget,
  viewer: AnnouncementViewer,
  now: Date = new Date(),
): boolean {
  if (canManageAnnouncements(viewer.role)) {
    return true;
  }
  if (!announcement.isActive) {
    return false;
  }
  if (isAnnouncementExpired(announcement.expiresAt, now)) {
    return false;
  }
  if (
    announcement.targetDepartmentId !== null &&
    announcement.targetDepartmentId !== viewer.departmentId
  ) {
    return false;
  }
  return true;
}

/**
 * Cek apakah karyawan berhak/perlu meng-acknowledge pengumuman tertentu.
 * Harus aktif, belum kedaluwarsa, dan sesuai target audiens (atau pengelola).
 */
export function canEmployeeAcknowledgeAnnouncement(
  announcement: AnnouncementVisibilityTarget,
  viewer: AnnouncementViewer,
  now: Date = new Date(),
): boolean {
  if (!announcement.isActive) {
    return false;
  }
  if (isAnnouncementExpired(announcement.expiresAt, now)) {
    return false;
  }
  if (
    announcement.targetDepartmentId !== null &&
    announcement.targetDepartmentId !== viewer.departmentId &&
    !canManageAnnouncements(viewer.role)
  ) {
    return false;
  }
  return true;
}

export function sortAnnouncementsPinnedFirst<
  T extends { isPinned: boolean; publishedAt: string },
>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    return b.publishedAt.localeCompare(a.publishedAt);
  });
}

export function computeReadReceiptPercentage(
  readCount: number,
  totalAudience: number,
): number {
  if (totalAudience <= 0) {
    return 0;
  }
  const bounded = Math.max(0, Math.min(readCount, totalAudience));
  return Math.round((bounded / totalAudience) * 100);
}

export function countUnreadRequiredAnnouncements(
  items: readonly Pick<
    AnnouncementItem,
    "isActive" | "requiresAcknowledgment" | "hasAcknowledged" | "expiresAt"
  >[],
  now: Date = new Date(),
): number {
  return items.filter(
    (item) =>
      item.isActive &&
      item.requiresAcknowledgment &&
      !item.hasAcknowledged &&
      !isAnnouncementExpired(item.expiresAt, now),
  ).length;
}
