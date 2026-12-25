import type { UserRole } from "@/shared/constants/roles";

export const ROLE_LABELS: Record<UserRole, string> = {
  employee: "Karyawan",
  lead: "Atasan / Lead",
  hr_ga: "HR / GA",
  admin: "Admin IT",
};

const rupFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function formatRupiah(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || amount === "") {
    return "Rp 0";
  }
  const numeric = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(numeric)) {
    return "Rp 0";
  }
  return rupFormatter.format(numeric).replace(/\u00a0/g, " ");
}

const dateWibFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateTimeWibFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDateWib(
  dateInput: Date | string | null | undefined,
): string {
  if (!dateInput) {
    return "-";
  }
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return dateWibFormatter.format(date);
}

export function formatDateTimeWib(
  dateInput: Date | string | null | undefined,
): string {
  if (!dateInput) {
    return "-";
  }
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return `${dateTimeWibFormatter.format(date)} WIB`;
}
