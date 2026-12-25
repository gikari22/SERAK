import Link from "next/link";
import { Ticket } from "@phosphor-icons/react/ssr";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { EmptyState } from "@/shared/ui";

export const dynamic = "force-dynamic";

export default async function TicketsPlaceholderPage() {
  await requireActiveEmployee();

  return (
    <div className="space-y-4">
      <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
        Tiket Antar Divisi
      </h1>
      <EmptyState
        icon={<Ticket size={40} weight="regular" />}
        title="Modul segera hadir di Fase 3"
        description="Pelaporan problem antar divisi lengkap dengan prioritas SLA, diskusi thread, dan referensi dokumen ERP akan tersedia pada Fase 3."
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
