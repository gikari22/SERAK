export type AnnouncementCategory = "pengumuman" | "memo" | "sop";

export interface AnnouncementItem {
  id: string;
  category: AnnouncementCategory;
  title: string;
  content: string;
  documentUrl: string | null;
  targetDepartmentId: string | null;
  targetDepartmentCode: string | null;
  targetDepartmentName: string | null;
  isPinned: boolean;
  requiresAcknowledgment: boolean;
  isActive: boolean;
  publishedAt: string;
  expiresAt: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  hasAcknowledged: boolean;
  acknowledgedAt: string | null;
  readCount?: number;
  targetAudienceCount?: number;
}

export interface AnnouncementReadReceiptEntry {
  employeeId: string;
  nik: string;
  fullName: string;
  departmentCode: string;
  departmentName: string;
  hasRead: boolean;
  readAt: string | null;
}

export interface AnnouncementReadStats {
  announcementId: string;
  title: string;
  category: AnnouncementCategory;
  targetLabel: string;
  readCount: number;
  totalAudience: number;
  percentage: number;
  entries: AnnouncementReadReceiptEntry[];
}

export interface AnnouncementDepartmentOption {
  id: string;
  code: string;
  name: string;
}

export interface AnnouncementsWorkspaceBundle {
  items: AnnouncementItem[];
  unreadRequiredCount: number;
  departments: AnnouncementDepartmentOption[];
  canManage: boolean;
}
