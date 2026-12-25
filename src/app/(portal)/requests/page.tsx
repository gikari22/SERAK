import Link from "next/link";
import { CalendarBlank } from "@phosphor-icons/react/ssr";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { EmptyState } from "@/shared/ui";

export const dynamic = "force-dynamic";

export default async function RequestsPlaceholderPage() {
  await requireActiveEmployee();

  return (
    <div className="space-y-4">
      <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
        Pengajuan HR
      </h1>
      <EmptyState
        icon={<CalendarBlank size={40} weight="regular" />}
        title="Modul segera hadir di Fase 2"
        description="Pengajuan cuti, izin, lembur (SPL), dan koreksi absen dengan lampiran privat Cloudflare R2 akan tersedia pada Fase 2."
        action={
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            Kembali ke Beranda
          </Link>
        }
      />
    </div>
  );
}
