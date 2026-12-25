import Link from "next/link";
import { Package } from "@phosphor-icons/react/ssr";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { EmptyState } from "@/shared/ui";

export const dynamic = "force-dynamic";

export default async function AssetsPlaceholderPage() {
  await requireActiveEmployee();

  return (
    <div className="space-y-4">
      <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
        Aset & Peminjaman
      </h1>
      <EmptyState
        icon={<Package size={40} weight="regular" />}
        title="Modul segera hadir di Fase 1C"
        description="Katalog aset, pengajuan pinjam anti double-borrow, kalkulasi denda dinamis, dan cetak PDF Bukti Peminjaman akan dirilis pada Fase 1C."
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
