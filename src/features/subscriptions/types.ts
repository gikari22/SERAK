/**
 * Tipe domain langganan & lisensi digital SaaS selaras dengan
 * `src/db/schema/subscriptions.ts` dan `src/db/schema/enums.ts`.
 */
export type SubscriptionBillingCycle = "monthly" | "quarterly" | "yearly";

export type SubscriptionStatus = "active" | "paused" | "cancelled";

export type SubscriptionSeatStatus = "active" | "revoked";

export type SubscriptionRenewalUrgency =
  | "overdue"
  | "due_soon"
  | "ok"
  | "inactive";

export interface SubscriptionRenewalStatus {
  daysUntilRenewal: number;
  isDueSoon: boolean;
  isOverdue: boolean;
  urgency: SubscriptionRenewalUrgency;
  badgeLabel: string | null;
}

export interface SubscriptionSeatRecord {
  id: string;
  subscriptionId: string;
  employeeId: string;
  employeeNik: string;
  employeeName: string;
  employeeDepartmentCode: string;
  employeeDepartmentName: string;
  accountEmail: string | null;
  status: SubscriptionSeatStatus;
  assignedAt: string;
  revokedAt: string | null;
  revokedByName: string | null;
  notes: string | null;
}

export interface SoftwareSubscriptionRecord {
  id: string;
  name: string;
  vendor: string;
  category: string;
  billingCycle: SubscriptionBillingCycle;
  costPerCycle: number;
  monthlyCostEstimate: number;
  currency: string;
  totalSeats: number;
  activeSeatsCount: number;
  renewalDate: string;
  renewalStatus: SubscriptionRenewalStatus;
  ownerDepartmentId: string;
  ownerDepartmentCode: string;
  ownerDepartmentName: string;
  picEmployeeId: string | null;
  picEmployeeName: string | null;
  status: SubscriptionStatus;
  notes: string | null;
  seats: SubscriptionSeatRecord[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Tampilan aman untuk role `employee` (tanpa informasi biaya/kapasitas perusahaan
 * dan tanpa seat milik karyawan lain).
 */
export interface MySubscriptionSeatItem {
  seatId: string;
  subscriptionId: string;
  subscriptionName: string;
  vendor: string;
  category: string;
  subscriptionStatus: SubscriptionStatus;
  accountEmail: string | null;
  assignedAt: string;
  notes: string | null;
}

/**
 * Daftar seat aktif tim divisi (untuk role `lead`, tanpa bocor biaya langganan divisi lain).
 */
export interface DepartmentTeamSeatItem {
  seatId: string;
  subscriptionId: string;
  subscriptionName: string;
  vendor: string;
  category: string;
  employeeId: string;
  employeeNik: string;
  employeeName: string;
  accountEmail: string | null;
  assignedAt: string;
}

export interface SubscriptionWorkspaceSummary {
  activeSubscriptionsCount: number;
  usedSeatsCount: number;
  totalSeatsCount: number;
  estimatedMonthlyCostIdr: number;
  dueSoonCount: number;
  overdueCount: number;
}

export interface SubscriptionsWorkspaceBundle {
  accessMode: "manage" | "department_readonly" | "self";
  subscriptions: SoftwareSubscriptionRecord[];
  mySeats: MySubscriptionSeatItem[];
  departmentTeamSeats: DepartmentTeamSeatItem[];
  summary: SubscriptionWorkspaceSummary | null;
}
