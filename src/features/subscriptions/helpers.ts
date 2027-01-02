import type {
  SubscriptionBillingCycle,
  SubscriptionRenewalStatus,
  SubscriptionStatus,
} from "@/features/subscriptions/types";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export function toWibIsoDate(date: Date): string {
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

function diffIsoCalendarDays(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  return Math.floor(
    (Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000,
  );
}

/**
 * Normalisasi estimasi biaya bulanan dalam Rupiah (bilangan bulat).
 */
export function normalizeMonthlyCostIdr(
  costPerCycle: number,
  billingCycle: SubscriptionBillingCycle,
): number {
  if (billingCycle === "monthly") {
    return Math.round(costPerCycle);
  }
  if (billingCycle === "quarterly") {
    return Math.round(costPerCycle / 3);
  }
  return Math.round(costPerCycle / 12);
}

/**
 * Helper murni reminder jatuh tempo H-7 berbasis kalender WIB (UTC+7).
 * Khusus status `active`:
 * - `0 <= daysUntilRenewal <= 7` -> `isDueSoon: true`
 * - `daysUntilRenewal < 0` -> `isOverdue: true`
 */
export function getSubscriptionRenewalStatus(
  renewalDate: string | Date,
  now: Date = new Date(),
  status: SubscriptionStatus = "active",
): SubscriptionRenewalStatus {
  const todayWibIso = toWibIsoDate(now);
  const renewalIso =
    typeof renewalDate === "string"
      ? renewalDate.slice(0, 10)
      : toWibIsoDate(renewalDate);

  const daysUntilRenewal = diffIsoCalendarDays(todayWibIso, renewalIso);

  if (status !== "active") {
    return {
      daysUntilRenewal,
      isDueSoon: false,
      isOverdue: false,
      urgency: "inactive",
      badgeLabel: null,
    };
  }

  if (daysUntilRenewal < 0) {
    return {
      daysUntilRenewal,
      isDueSoon: false,
      isOverdue: true,
      urgency: "overdue",
      badgeLabel: `Lewat ${Math.abs(daysUntilRenewal)} hari`,
    };
  }

  if (daysUntilRenewal <= 7) {
    return {
      daysUntilRenewal,
      isDueSoon: true,
      isOverdue: false,
      urgency: "due_soon",
      badgeLabel:
        daysUntilRenewal === 0 ? "Hari Ini (H-0)" : `H-${daysUntilRenewal}`,
    };
  }

  return {
    daysUntilRenewal,
    isDueSoon: false,
    isOverdue: false,
    urgency: "ok",
    badgeLabel: null,
  };
}
