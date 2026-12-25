import { redirect } from "next/navigation";
import { AuthError, ForbiddenError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { LoginForm } from "@/features/auth/components/login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  let destination: string | null = null;

  try {
    await requireActiveEmployee();
    destination = "/dashboard";
  } catch (error) {
    if (error instanceof ForbiddenError && error.code === "PASSWORD_CHANGE_REQUIRED") {
      destination = "/change-password";
    } else if (!(error instanceof AuthError)) {
      destination = null;
    }
  }

  if (destination) {
    redirect(destination);
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-heading text-lg font-semibold text-slate-900">
          Masuk ke Portal
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Gunakan NIK karyawan atau email kantor Anda.
        </p>
      </div>
      <LoginForm />
      <p className="border-t border-slate-100 pt-3 text-center text-xs text-slate-500">
        Lupa password? Hubungi tim HR / Admin untuk reset akun.
      </p>
    </div>
  );
}
