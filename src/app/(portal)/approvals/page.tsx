import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckSquareOffset } from "@phosphor-icons/react/ssr";
import { ForbiddenError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { EmptyState } from "@/shared/ui";

export const dynamic = "force-dynamic";

export default async function ApprovalsPlaceholderPage() {
  let forbidden = false;

  try {
    await requireActiveEmployee({ roles: ["lead", "hr_ga", "admin"] });
  } catch (error) {
    if (error instanceof ForbiddenError) {
      forbidden = true;
    } else {
      throw error;
    }
  }

  if (forbidden) {
    redirect("/dashboard");
  }

  return (
    <div className="space-y-4">
      <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
        Inbox Approval
      </h1>
      <EmptyState
        icon={<CheckSquareOffset size={40} weight="regular" />}
        title="Modul segera hadir di Fase 2"
        description="Antrean persetujuan berjenjang Atasan ke HR beserta peringatan dan eskalasi otomatis akan tersedia pada Fase 2."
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
