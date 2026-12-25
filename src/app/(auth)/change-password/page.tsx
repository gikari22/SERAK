import { redirect } from "next/navigation";
import { AuthError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { LogoutButton } from "@/features/auth/components/logout-button";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  let actor: Awaited<ReturnType<typeof requireActiveEmployee>> | null = null;

  try {
    actor = await requireActiveEmployee({ allowMustChangePassword: true });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect("/login");
    }
    throw error;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
          {actor.mustChangePassword
            ? "Wajib Ganti Password Awal"
            : "Ganti Password"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {actor.mustChangePassword
            ? `Halo ${actor.fullName} (${actor.nik}), buat password pribadi baru sebelum menggunakan portal.`
            : "Pastikan password baru Anda mudah diingat namun aman."}
        </p>
      </div>
      <ChangePasswordForm />
      <div className="border-t border-slate-200 pt-4">
        <LogoutButton />
      </div>
    </div>
  );
}
